"use server";

import { headers } from "next/headers";
import { after } from "next/server";

import { createAccount, currentCustomer, detailsFrom, setMarketing } from "@/lib/account/auth";
import { priceDeals, type LiveCampaign } from "@/lib/catalog/campaigns";
import { codeDeal, dealsWithCode } from "@/lib/campaignCodes";
import { getLiveDeals } from "@/lib/campaigns";
import { rands } from "@/lib/catalog/listing";
import { clampQuantity } from "@/lib/catalog/purchase";
import type { Availability } from "@/lib/catalog/stock";
import { getProducts } from "@/lib/catalog/queries";
import { findLockers, fitsALocker, packCart, quote, quoteLocker, type LockerQuote } from "@/lib/checkout/courier";
import { addressErrors, cleanAddress, hasErrors, readAddress } from "@/lib/checkout/details";
import { LOCKER_ID, readOrderInput, receiptPath, type Checkout, type LockerChoice, type Quote } from "@/lib/checkout/order";
import { priceOrder, reportPaid, startAttempt } from "@/lib/checkout/orders";
import { payfastReady, startPayment } from "@/lib/checkout/payfast";
import { POLICIES_VERSION } from "@/lib/legal";
import { callerIp, rateLimit } from "@/lib/rateLimit";
import { requestSubscription } from "@/lib/subscribers";

/**
 * The details step's two calls to the server. Each is a public endpoint and
 * trusts nothing it is sent: the quote prices the cart from the catalogue,
 * and placing the order prices everything again.
 */

const PAYMENT_OFF = "Online payment isn’t switched on yet. Please call the shop to place this order.";

/**
 * Each press of Pay asks PayFast for a payment under the shop's name and
 * freezes the order again, so one address gets this many in ten minutes:
 * far past a customer changing their mind, short of a script.
 */
const payAllowed = rateLimit(30, 10 * 60 * 1000);

/**
 * Each quote is a call to The Courier Guy with the shop's key, whose API
 * limits its rate and forbids excessive automated use: enough here for a
 * customer trying several addresses, too few for a script to get the
 * shop's account throttled.
 */
const quoteAllowed = rateLimit(40, 10 * 60 * 1000);

/**
 * Each try at a code reads the shop's records. A code is 50 bits, so guessing
 * one is hopeless; this keeps the guesses from costing the shop reads.
 */
const codeAllowed = rateLimit(15, 10 * 60 * 1000);

/**
 * Each tick of marketing email by someone with no account emails their address
 * a link to confirm, so one address gets this many in an hour: Pay pressed
 * again after a closed window, never a way to fill someone's inbox.
 */
const confirmAllowed = rateLimit(3, 60 * 60 * 1000);

/**
 * The marketing tick at checkout, for someone whose account doesn't already
 * have it made as they pay. Signed in, the session proves the address, so the
 * account's choice is switched on (source `checkout`). With no account, the
 * address is unproven, so it is asked to confirm by emailed link like the
 * footer's sign-up (`requestSubscription`): ticking never subscribes someone
 * else's address. Never holds up or fails the payment.
 */
async function agreeToMarketing(uid: string | null, email: string): Promise<void> {
  try {
    if (uid) await setMarketing(uid, true, "checkout");
    else if (confirmAllowed(email)) await requestSubscription(email);
  } catch (e) {
    console.error("Marketing tick not recorded", e);
  }
}

export type CodeResult = { ok: true; code: string; deal: LiveCampaign } | { ok: false; error: string };

/**
 * Whether a one-time code can be used now, and the campaign it brings, for
 * the cart to price with. Placing the order checks it again; nothing is used
 * up until the order is paid.
 */
export async function checkCodeAction(raw: unknown): Promise<CodeResult> {
  if (!codeAllowed(callerIp(await headers()) ?? "unknown")) return { ok: false, error: "That’s a lot of tries. Wait a few minutes, then try again." };
  return codeDeal(raw);
}

/** The cart's lines the shop sells, from the catalogue. */
async function knownLines(lines: { sku: string; quantity: number }[]) {
  const products = await getProducts();
  const bySku = new Map(products.flatMap((p) => p.variants.map((v) => [v.sku, { p, v }] as const)));
  return lines.slice(0, 100).flatMap((l) => {
    const found = bySku.get(String(l?.sku));
    return found && found.v.price !== null ? [{ ...found, quantity: clampQuantity(Number(l.quantity)) }] : [];
  });
}

/** The parcels the cart packs into. */
const parcelsOf = (known: Awaited<ReturnType<typeof knownLines>>) => packCart(known.map((k) => ({ p: k.p, sku: k.v.sku, quantity: k.quantity })));

/** A cart's lines as the browser sends them. */
type CartLines = { sku: string; quantity: number }[];

/** The parcels the cart's lines, as the browser sends them, pack into. */
const cartParcels = async (lines: CartLines) => parcelsOf(await knownLines(lines));

/** Courier services to an address, for the cart as it stands. */
export async function quoteDelivery(rawAddress: unknown, lines: { sku: string; quantity: number }[], code?: unknown): Promise<Quote> {
  const address = readAddress(rawAddress);
  if (!address || hasErrors(addressErrors(address)) || !Array.isArray(lines)) return { ok: false, reason: "no-service" };
  if (!quoteAllowed(callerIp(await headers()) ?? "unknown")) return { ok: false, reason: "unavailable" };
  // Its worth after the live deals (and the code's), for the cover.
  const [known, deals] = await Promise.all([knownLines(lines), getLiveDeals().then((shown) => dealsWithCode(shown, code))]);
  const value = priceDeals(known.map((k) => ({ sku: k.v.sku, price: k.v.price!, quantity: k.quantity })), deals).total;
  return quote(cleanAddress(address), value, await parcelsOf(known));
}

/**
 * A delivery to a locker, for the cart as it stands: the locker's one
 * service, or why there is none (`no-locker`: it isn't taking deliveries;
 * `no-service`: the order doesn't fit it). Only the parcels count: a locker
 * takes no declared value, so the goods' worth and deals don't.
 */
export type { LockerQuote };

export async function quoteLockerDelivery(rawLocker: unknown, lines: CartLines): Promise<LockerQuote> {
  if (typeof rawLocker !== "string" || !LOCKER_ID.test(rawLocker) || !Array.isArray(lines)) return { ok: false, reason: "no-locker" };
  if (!quoteAllowed(callerIp(await headers()) ?? "unknown")) return { ok: false, reason: "unavailable" };
  return quoteLocker(rawLocker, await cartParcels(lines));
}

/** Whether the cart packs into parcels a locker takes: false offers no locker at checkout, before the customer looks for one. */
export async function lockerFitAction(lines: CartLines): Promise<boolean> {
  return Array.isArray(lines) && fitsALocker(await cartParcels(lines));
}

/**
 * Each search is a call to TCG with the shop's key: enough for a customer
 * looking around a few places, too few for a script to map TCG's lockers
 * through the shop's account.
 */
const lockerSearchAllowed = rateLimit(30, 10 * 60 * 1000);

/**
 * TCG's lockers near the customer (the browser's location, which goes
 * nowhere but TCG's search) or matching what they typed, with a compartment
 * the cart's parcels fit; null when TCG couldn't be asked, `too-many` when
 * this address has searched as often as it may for now.
 */
export async function findLockersAction(raw: unknown, lines?: CartLines): Promise<LockerChoice[] | null | "too-many"> {
  const q = raw as { lat?: unknown; lng?: unknown; search?: unknown } | null;
  if (!lockerSearchAllowed(callerIp(await headers()) ?? "unknown")) return "too-many";
  const { lat, lng } = q ?? {};
  const search = typeof q?.search === "string" ? q.search.trim().slice(0, 60) : "";
  // South Africa, roughly: TCG has no lockers elsewhere. About 100 m: enough to find the lockers near them, no more of where they are.
  const query =
    typeof lat === "number" && typeof lng === "number" && lat >= -35.5 && lat <= -21.5 && lng >= 16 && lng <= 33.5
      ? { near: { lat: Math.round(lat * 1e3) / 1e3, lng: Math.round(lng * 1e3) / 1e3 } }
      : search.length >= 2
        ? { search }
        : null;
  if (!query) return [];
  // Packed while TCG is asked for the lockers; a cart that can't be packed just leaves the list unfiltered.
  return findLockers(query, Array.isArray(lines) && lines.length ? cartParcels(lines).catch(() => undefined) : undefined);
}

export type PlaceResult =
  | { ok: true; ref: string; token: string; checkout: Checkout }
  /**
   * `total`: the server's own total when it differs from the one shown, which
   * the customer then sees and can pay: so a difference between the browser's
   * pricing and the server's can never leave them unable to.
   */
  | { ok: false; error: string; field?: string; paid?: true; receipt?: string; limits?: Availability; total?: number };

/**
 * Prices and saves the order as pending, then starts the payment. When the
 * total differs from the one shown, nothing is saved: the customer sees the
 * new total first. Nothing is saved either without the customer's tick
 * agreeing to the policies as they stand (`POLICIES_VERSION`), which the
 * order and its payment attempt keep, with the time.
 *
 * A `password` means the customer ticked "Save my details": their account is
 * made (and they are signed in) before the order is saved, so the order
 * carries it. `marketing` is the optional tick above the terms, asked only of
 * someone with no account or an account that has it off: an account made now
 * records it with the account, a signed-in customer's choice is switched on,
 * and an address with no account is emailed a link to confirm. It is acted on
 * only once the order is saved and the payment started.
 * The password goes to Firebase only, never into the order. If
 * the account can't be made, nothing is saved and the customer is told why.
 * A customer already signed in (say, paying again after closing PayFast)
 * keeps the account they have.
 */
export async function placeOrder(raw: unknown, onsite: boolean, password?: unknown, marketing?: unknown): Promise<PlaceResult> {
  if (!payfastReady()) return { ok: false, error: PAYMENT_OFF };
  if (!payAllowed(callerIp(await headers()) ?? "unknown")) return { ok: false, error: "That’s a lot of tries at once. Wait a few minutes, then pay again." };
  const input = readOrderInput(raw);
  if (!input) return { ok: false, error: "Something went wrong reading your order. Reload the page and try again." };
  // The tick is the customer's agreement to the policies as they stand; a page opened before they changed must show the new ones first.
  if (input.accepted !== POLICIES_VERSION) {
    return input.accepted
      ? { ok: false, error: "Our terms have been updated since this page opened. Reload it to see them, then tick and pay.", field: "terms" }
      : { ok: false, error: "Tick the box to agree to our terms, then pay.", field: "terms" };
  }

  // The account matters to pricing only for a reorder's old photos; priceOrder waits on it only then.
  const signedIn = currentCustomer();
  const [priced, customer] = await Promise.all([priceOrder(input, signedIn.then((c) => c?.uid ?? null)), signedIn]);
  if (!priced.ok) return priced;
  if (priced.order.total !== input.shownTotal) {
    return {
      ok: false,
      error: `We’ve checked the prices again: your total is now ${rands(priced.order.total)}. Check it, then pay.`,
      field: "total",
      total: priced.order.total,
    };
  }

  let uid = customer?.uid ?? null;
  let accountMade = false;
  if (!uid && typeof password === "string" && password) {
    // The order's own tick (checked above) is the agreement to the policies; the marketing tick beside the password is the separate one.
    const made = await createAccount(priced.order.contact.email, password, detailsFrom(priced.order), { policies: input.accepted, marketing: marketing === true });
    if ("error" in made) {
      const next = made.exists ? "Sign in above, or untick “Save my details” to pay without one." : "Or untick “Save my details” to pay without one.";
      return { ok: false, error: `${made.error} ${next}`, field: "password" };
    }
    uid = made.uid;
    accountMade = true;
  }

  const started = await startAttempt(priced.order, uid, input.key, POLICIES_VERSION);
  // Paid from this browser, which never saw the receipt (closed while PayFast confirmed it, say): the receipt starts the next order.
  // Or PayFast's window said it was paid and its notice is still to come: the receipt waits for it, rather than Pay taking a second payment.
  if (!started.ok && (started.reason === "paid" || started.reason === "reported")) {
    return { ok: false, error: "This order has already been paid.", paid: true, ...(started.token ? { receipt: receiptPath(priced.order.ref, started.token) } : {}) };
  }
  if (!started.ok && started.reason === "too-many") return { ok: false, error: "This order has been tried too many times. Call the shop and we’ll sort it out." };
  if (!started.ok) return { ok: false, error: "This order number belongs to another order. Call the shop and we’ll sort it out." };

  // Their account has it already when made just now; otherwise after the response, so the mail never delays payment.
  if (marketing === true && !accountMade) after(() => agreeToMarketing(uid, priced.order.contact.email.trim().toLowerCase()));

  const checkout = await startPayment(started.attempt, started.order.token, onsite);
  if (!checkout) return { ok: false, error: PAYMENT_OFF };
  return { ok: true, ref: started.order.ref, token: started.order.token, checkout };
}

/** PayFast's Onsite window said the payment went through: the order waits for its notice instead of offering Pay again (`reportPaid`). */
export async function reportPaidAction(ref: unknown, token: unknown): Promise<void> {
  if (typeof ref !== "string") return;
  await reportPaid(ref, token).catch((e) => console.error("Onsite payment not noted", ref, e));
}
