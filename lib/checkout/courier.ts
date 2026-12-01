import "server-only";

import { SHOP } from "@/app/site/data";
import type { ShopContact } from "@/lib/contact";
import { shippingBoxes, shopContact } from "@/lib/settings";
import type { SizedParcel } from "./boxes";
import { sizeOf } from "@/lib/catalog/measures";
import type { Product } from "@/lib/catalog/types";
import { pack, sidesOf } from "./packing";
import { type Address, type Contact, type Recipient } from "./details";
import { FREE_COVER, isEconomyCode, type DeliveryOption, type Handover, type Locker, type LockerChoice, type Quote, type TrackingEvent } from "./order";

/**
 * The Courier Guy's API, from the server only, with the account's key.
 * The reference is TCG's Postman collection (thecourierguy.co.za/api-docs).
 *
 * Settings: TCG_API_KEY, made in TCG's portal; TCG_API_URL, the host, which
 * defaults to production (https://api.portal.thecourierguy.co.za). TCG's
 * sandbox is https://api.shiplogic.com, with a key from a sandbox account:
 * a production key is refused there, and the reverse.
 *
 * Replies: errors are plain text unless the path is prefixed with /v3, and
 * fields with falsy values may be left out, so every reply is read
 * defensively. Prices are rands, VAT inclusive (`rate`); stored here in cents.
 *
 * Lockers (TCG's locker guide, `TCG_docs/`): either end of a waybill may be
 * one of TCG's lockers instead of an address (`*_pickup_point_id` with
 * provider `tcg-locker`, never alongside that end's address). A delivery
 * names the customer's locker; a drop-off names the generic `CG0000`, since
 * the sender may use any locker. Locker services carry their compartment in
 * their code ("L2LS - ECO": locker to locker, small), are quoted for every
 * compartment the parcels fit, and refuse any declared value.
 */

const HOST = "https://api.portal.thecourierguy.co.za";

export const courierReady = () => Boolean(process.env.TCG_API_KEY?.trim());

const base = () => (process.env.TCG_API_URL?.trim() || HOST).replace(/\/+$/, "");

/** Whether bookings go to TCG's sandbox (TCG_API_URL on api.shiplogic.com), where no parcel is collected. */
export const courierSandbox = () => /^https?:\/\/api\.shiplogic\.com(\/|$)/.test(base());

/** TCG refuses a declared value above R30,000 ("declared value is more than the allowed maximum (30000)"). */
const MAX_COVER = 3_000_000;

/** Cents to the whole rands declared: down, so the free cover is never passed by a few cents. */
const wholeRands = (cents: number) => Math.floor(Math.max(0, cents) / 100);

/** What an order of this value (cents) is declared at, insured in full: whole rands, up to TCG's maximum. In cents. */
export const fullCover = (value: number) => wholeRands(Math.min(value, MAX_COVER)) * 100;

const str = (x: unknown) => (typeof x === "string" ? x : "");

/** TCG's expected delivery window, when it gave both ends. */
const estimateOf = (from: unknown, to: unknown) => (typeof from === "string" && typeof to === "string" ? { estimate: { from, to } } : {});

type Reply = { status: number; body: unknown; message: string };

/**
 * One call to TCG: its status, its body read as JSON where it is JSON, and
 * its message (the JSON's `message` or the plain text), or null when TCG
 * couldn't be reached or didn't answer in time.
 */
async function tcg(path: string, init: { method?: "GET" | "POST"; body?: unknown; timeout?: number } = {}): Promise<Reply | null> {
  try {
    const res = await fetch(`${base()}${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${process.env.TCG_API_KEY?.trim()}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(init.timeout ?? 12_000),
    });
    const text = await res.text();
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      // Plain text: TCG's errors outside /v3.
    }
    const message = typeof body === "string" ? body : typeof (body as { message?: unknown })?.message === "string" ? (body as { message: string }).message : "";
    return { status: res.status, body, message: message.slice(0, 300) };
  } catch (e) {
    console.error("The Courier Guy unreachable", path, e);
    return null;
  }
}

/** The shop, as the courier collects from it. */
const COLLECTION = {
  type: "business",
  company: SHOP.name,
  street_address: SHOP.street,
  local_area: SHOP.town,
  city: SHOP.town,
  zone: SHOP.province,
  country: "ZA",
  code: SHOP.postcode,
};

const deliveryAddress = (a: Address) => ({
  type: "residential",
  company: "",
  street_address: a.street,
  local_area: a.suburb,
  city: a.city,
  zone: a.province,
  country: "ZA",
  code: a.code,
});

/** TCG's name for its own lockers, in every pickup-point field. */
const LOCKERS = "tcg-locker";

/** The generic locker: the shop drops the parcel at whichever of TCG's lockers it likes. */
const ANY_LOCKER = "CG0000";

/** One end of a waybill: the shop, a customer's door, or a locker by its id. */
export type Place = { kind: "shop" } | { kind: "door"; address: Address } | { kind: "locker"; id: string };

const SHOP_PLACE: Place = { kind: "shop" };
const DROP_OFF: Place = { kind: "locker", id: ANY_LOCKER };

/** One end in TCG's fields: an address, or a pickup point in place of it. */
const end = (side: "collection" | "delivery", p: Place) =>
  p.kind === "locker"
    ? { [`${side}_pickup_point_id`]: p.id, [`${side}_pickup_point_provider`]: LOCKERS }
    : { [`${side}_address`]: p.kind === "shop" ? COLLECTION : deliveryAddress(p.address) };

/** A route's two ends in TCG's fields. */
const legs = (from: Place, to: Place) => ({ ...end("collection", from), ...end("delivery", to) });

/** Whether either end is a locker: then TCG takes no declared value, no collection window and none of the account's extras. */
const viaLocker = (from: Place, to: Place) => from.kind === "locker" || to.kind === "locker";

const parcelOf = (p: SizedParcel) => ({ submitted_length_cm: p.length, submitted_width_cm: p.width, submitted_height_cm: p.height, submitted_weight_kg: p.weight });

type Rate = Omit<DeliveryOption, "cover" | "full">;

/** Added to every delivery price quoted to the customer (cents), on top of TCG's rate. The booking side (`priceWaybill`) and TCG's own charges stay at TCG's price. */
const DELIVERY_ADD = 2_000;

/** TCG's services on a route for one declared value (none through a locker), cheapest first, or why there are none. */
async function rates(from: Place, to: Place, parcels: SizedParcel[], cover: number): Promise<{ ok: true; rates: Rate[] } | Extract<Quote, { ok: false }>> {
  const declared = viaLocker(from, to) ? 0 : wholeRands(cover);
  const reply = await tcg("/rates", {
    method: "POST",
    body: {
      ...legs(from, to),
      parcels: parcels.map(parcelOf),
      ...(declared > 0 ? { declared_value: declared } : {}),
    },
  });
  if (!reply) return { ok: false, reason: "unavailable" };
  if (reply.status !== 200) {
    // A refusal here is the shop's request or TCG's service, never the customer's address: TCG answers an address it can't serve with no rates.
    console.error("Courier rates refused", reply.status, reply.message);
    return { ok: false, reason: "unavailable" };
  }
  const body = reply.body as { rates?: unknown; no_rates_reason?: unknown };
  const list = Array.isArray(body?.rates) ? body.rates : [];
  const found = list.flatMap((r): Rate[] => {
    const { rate, service_level: s } = (r ?? {}) as { rate?: unknown; service_level?: { code?: unknown; name?: unknown; description?: unknown } };
    if (typeof s?.code !== "string" || !s.code || typeof rate !== "number" || !(rate > 0)) return [];
    return [{ code: s.code, name: str(s.name).trim() || s.code, description: str(s.description).trim() || null, price: Math.round(rate * 100) + DELIVERY_ADD }];
  });
  if (found.length === 0) {
    if (body?.no_rates_reason) console.warn("Courier has no rates", body.no_rates_reason);
    return { ok: false, reason: "no-service" };
  }
  return { ok: true, rates: found.sort((a, b) => a.price - b.price) };
}

/** The parcels a cart's lines pack into, in the boxes as Settings has them now. */
export const packCart = async (lines: { p: Product; sku: string; quantity: number }[]): Promise<SizedParcel[]> =>
  pack(
    lines.map((l) => ({ size: sizeOf(l.p, l.sku), quantity: l.quantity })),
    await shippingBoxes(),
  );

/**
 * Every service the courier offers to this door for these parcels, cheapest
 * first, in cents. Door-to-door services are priced with the order's value
 * declared up to the free cover, and where the order is worth more, priced
 * again with its full value (up to TCG's maximum) declared: `full`, which the
 * customer may choose. When the full value costs nothing more, it is simply
 * the cover.
 *
 * Economy is priced on the shop dropping the parcel at a locker (TCG's
 * locker-to-door rate, no cover) whenever that is cheaper than TCG
 * collecting it: the option then keeps door-to-door Economy's name, and
 * insuring the full value books door-to-door Economy instead (`full.code`).
 * Faster services are always collected from the shop.
 */
export async function quote(address: Address, value: number, parcels: SizedParcel[]): Promise<Quote> {
  if (!courierReady()) return { ok: false, reason: "not-set-up" };
  const door: Place = { kind: "door", address };
  const free = wholeRands(Math.min(value, FREE_COVER)) * 100;
  const all = fullCover(value);

  const [basic, insured, dropped] = await Promise.all([
    rates(SHOP_PLACE, door, parcels, free),
    all > free ? rates(SHOP_PLACE, door, parcels, all) : null,
    rates(DROP_OFF, door, parcels, 0),
  ]);
  if (!basic.ok && !dropped.ok) return basic;
  const fullBy = new Map(insured?.ok ? insured.rates.map((r) => [r.code, r.price]) : []);

  const collected = (basic.ok ? basic.rates : []).map((r): DeliveryOption => {
    const fullPrice = fullBy.get(r.code);
    if (fullPrice === undefined) return { ...r, cover: free, full: null };
    if (fullPrice <= r.price) return { ...r, price: fullPrice, cover: all, full: null };
    return { ...r, cover: free, full: { price: fullPrice, cover: all } };
  });
  const locker = dropped.ok ? dropped.rates[0] : null;
  const economy = collected.find((o) => isEconomyCode(o.code));
  if (!locker || (economy && economy.price <= locker.price)) return { ok: true, options: collected.sort((a, b) => a.price - b.price) };

  // Insuring the full value is door-to-door Economy at that cover: its own `full`, or itself when it already covers it at no extra cost.
  const insurable = all > free && economy ? (economy.full ?? (economy.cover >= all ? { price: economy.price, cover: economy.cover } : null)) : null;
  const dropOff: DeliveryOption = {
    code: locker.code,
    name: economy?.name ?? "Economy",
    description: economy?.description ?? null,
    price: locker.price,
    cover: 0,
    full: insurable && economy ? { ...insurable, code: economy.code } : null,
  };
  return { ok: true, options: [dropOff, ...collected.filter((o) => !isEconomyCode(o.code))].sort((a, b) => a.price - b.price) };
}

/** A locker service's compartment, from its code ("L2LS - ECO" → "S"), as TCG's lockers list their compartments ("V4-S"). */
const compartmentOf = (code: string) => /^[A-Z]2[A-Z](XS|XL|S|M|L)(?![A-Z])/.exec(code)?.[1] ?? null;

/** Whether a locker that lists these compartments ("V4-S"…) has this one ("S"): one that lists none is taken to have it, as TCG prices it. */
const hasCompartment = (sizes: string[], size: string | null) => !sizes.length || (size !== null && sizes.includes(`V4-${size}`));

/** A delivery to a locker as checkout offers it: the one service, and the locker as TCG lists it now. */
export type LockerQuote = { ok: true; option: DeliveryOption; locker: Locker } | Extract<Quote, { ok: false }> | { ok: false; reason: "no-locker" };

/**
 * The delivery to this locker for these parcels, priced on the shop dropping
 * them at a locker near it (TCG's locker-to-locker rate): the smallest
 * compartment they fit that the locker has. No cover: TCG's lockers take no
 * declared value. `no-locker` when TCG doesn't list the locker as one that
 * takes deliveries now.
 */
export async function quoteLocker(id: string, parcels: SizedParcel[]): Promise<LockerQuote> {
  if (!courierReady()) return { ok: false, reason: "not-set-up" };
  const [found, priced] = await Promise.all([getLocker(id), rates(DROP_OFF, { kind: "locker", id }, parcels, 0)]);
  if (!found) return { ok: false, reason: found === null ? "no-locker" : "unavailable" };
  if (!priced.ok) return priced;
  const fits = priced.rates.find((r) => hasCompartment(found.sizes, compartmentOf(r.code)));
  if (!fits) return { ok: false, reason: "no-service" };
  // TCG's own description of the service, which is where its delivery time is told, as on the door's services.
  return { ok: true, option: { code: fits.code, name: "Courier Guy locker", description: fits.description, price: fits.price, cover: 0, full: null }, locker: found.locker };
}

/**
 * The most a locker compartment takes, as TCG's locker guide gives it
 * (`TCG_docs/`): 60 × 41 × 69 cm and 20 kg. In cm, longest side first.
 */
const LOCKER_MAX = { sides: [69, 60, 41], kg: 20 };

/** Whether every parcel fits a locker's largest compartment, turned whichever way. Which compartment it takes is TCG's to say, when it is priced. */
export const fitsALocker = (parcels: SizedParcel[]) =>
  parcels.length > 0 && parcels.every((p) => p.weight <= LOCKER_MAX.kg && sidesOf(p).every((s, i) => s <= LOCKER_MAX.sides[i]));

// ─── Lockers ───────────────────────────────────────────────────────────────────

/** How many lockers one search lists. */
const LOCKERS_LISTED = 8;

/** Kilometres between two points, as the crow flies. */
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
};

/** A TCG pickup point as a locker the customer may choose, or null: only lockers (not Pudo points or counters), online and shown. */
function readLocker(x: unknown, near?: { lat: number; lng: number }): LockerChoice | null {
  const p = x as Record<string, unknown> | null;
  if (!p || p.type !== "locker" || p.pickup_point_provider !== LOCKERS || p.is_hidden === true || (p.status && p.status !== "online")) return null;
  const id = str(p.pickup_point_id);
  const a = (p.address ?? {}) as Record<string, unknown>;
  const name = str(p.name).trim();
  if (!id || !name) return null;
  const street = [str(a.street_address).trim(), str(a.local_area).trim()].filter(Boolean).join(", ");
  const at = typeof p.lat === "number" && typeof p.lng === "number" ? { lat: p.lat, lng: p.lng } : null;
  return {
    id,
    name,
    address: street || str(a.entered_address).trim(),
    city: str(a.city).trim(),
    province: str(a.zone).trim(),
    hours: str(p.trading_hours).trim() || null,
    directions: str(p.description).trim() || null,
    distance: near && at ? Math.round(km(near, at) * 10) / 10 : null,
    sizes: Array.isArray(p.available_compartment_sizes) ? p.available_compartment_sizes.filter((s): s is string => typeof s === "string") : [],
  };
}

/**
 * TCG's pickup points for a query, as it lists them: [] when none match (TCG
 * answers with a 400 "no pickup points found", or a null list), null when TCG
 * couldn't be asked.
 */
async function pickupPoints(params: URLSearchParams): Promise<unknown[] | null> {
  const reply = await tcg(`/pickup-points?${params}`);
  if (reply && reply.status === 400 && /no pickup points/i.test(reply.message)) return [];
  if (!reply || reply.status !== 200) return null;
  // { pickup_points: [...] | null, count }
  const body = reply.body as { pickup_points?: unknown; count?: unknown } | null;
  if (body?.pickup_points === null && body.count === 0) return [];
  return Array.isArray(body?.pickup_points) ? body.pickup_points : null;
}

/**
 * TCG's lockers near a point (within about 20 km, nearest first) or matching
 * a name, suburb or town; null when TCG couldn't be asked. Never Pudo points
 * or counters: the shop delivers to lockers only.
 *
 * Given the order's parcels, only lockers with a compartment they fit are
 * listed: TCG prices a locker delivery for every compartment the parcels fit,
 * so one price asked for the first locker found says which compartments
 * those are, and is kept a while for the same parcels, so a customer trying
 * several places asks TCG once. A locker that lists no compartments stays
 * in, as `quoteLocker` takes it; if TCG can't price, nothing is left out.
 * The parcels are packed while TCG is asked for the lockers.
 */
export async function findLockers(q: { near: { lat: number; lng: number } } | { search: string }, packing?: Promise<SizedParcel[] | undefined>): Promise<LockerChoice[] | null> {
  if (!courierReady()) return null;
  const params = new URLSearchParams({ type: "locker", limit: String(LOCKERS_LISTED * 2) });
  if ("near" in q) {
    params.set("lat", String(q.near.lat));
    params.set("lng", String(q.near.lng));
    params.set("order_closest", "true");
  } else params.set("search", q.search);
  const [list, parcels] = await Promise.all([pickupPoints(params), packing]);
  if (!list) return null;
  const near = "near" in q ? q.near : undefined;
  const lockers = list.flatMap((x) => readLocker(x, near) ?? []);
  if (!parcels?.length || !lockers.length) return lockers.slice(0, LOCKERS_LISTED);

  const fit = await compartmentsFor(parcels, lockers[0].id);
  return (fit.length ? lockers.filter((l) => fit.some((size) => hasCompartment(l.sizes, size))) : lockers).slice(0, LOCKERS_LISTED);
}

/** What `compartmentsFor` has learnt, by the parcels' sizes and weights. */
const fitting = new Map<string, { at: number; sizes: string[] }>();

/** The compartments these parcels fit: TCG's answer for one locker, kept ten minutes on this server. Empty when TCG couldn't price. */
async function compartmentsFor(parcels: SizedParcel[], lockerId: string): Promise<string[]> {
  const key = JSON.stringify(parcels.map(parcelOf));
  const kept = fitting.get(key);
  if (kept && Date.now() - kept.at < 10 * 60_000) return kept.sizes;
  const priced = await rates(DROP_OFF, { kind: "locker", id: lockerId }, parcels, 0);
  if (!priced.ok) return [];
  const sizes = [...new Set(priced.rates.flatMap((r) => compartmentOf(r.code) ?? []))];
  if (fitting.size >= 200) fitting.clear();
  fitting.set(key, { at: Date.now(), sizes });
  return sizes;
}

/** One locker as TCG lists it now, with its compartments; null when it isn't a locker that takes deliveries, undefined when TCG couldn't be asked. */
async function getLocker(id: string): Promise<{ locker: Locker; sizes: string[] } | null | undefined> {
  const list = await pickupPoints(new URLSearchParams({ pickup_point_id: id, pickup_point_provider: LOCKERS }));
  if (!list) return undefined;
  const found = list.map((x) => readLocker(x)).find((l) => l?.id === id);
  if (!found) return null;
  const { name, address, city, province, hours, directions, sizes } = found;
  return { locker: { id, name, address, city, province, hours, directions }, sizes };
}

// ─── Shipments ─────────────────────────────────────────────────────────────────

/** One of the account's paid extras (`/rates/opt-in`): a flat surcharge, or a time-based one (a Saturday, early or after-hours slot). */
export type Extra = { id: number; kind: "flat" | "timed"; name: string; charge: number; applies: "collection" | "delivery" | null };

/**
 * What staff choose when booking, beyond the boxes: the day the courier may
 * collect from (`YYYY-MM-DD`, the shop's date), the hours it may collect in
 * (`HH:MM`), and the account's extras to add, by id.
 */
export type BookingOptions = { collectionDate: string | null; after: string | null; before: string | null; extras: number[] };

export const NO_OPTIONS: BookingOptions = { collectionDate: null, after: null, before: null, extras: [] };

/** Out to the customer, or back from them to the shop (a return of a delivered waybill). */
export type Direction = "out" | "return";

/**
 * A waybill to price or book. `to` is the customer's end: their door or their
 * locker. `handover` is how an outbound parcel reaches TCG: dropped by the
 * shop at any locker, or collected from the shop. `service.cover` is the
 * value declared (none through a locker). A return names the delivered
 * waybill it returns (`returnOf`, its short reference) and comes from the
 * customer's door and contact, or from any locker they drop it at, to the shop.
 */
export type Booking = {
  ref: string;
  direction: Direction;
  contact: Contact;
  to: Place;
  handover: Handover;
  recipient: Recipient | null;
  service: { code: string; cover?: number };
  parcels: SizedParcel[];
  options: BookingOptions;
  /** The extras chosen, as the account lists them: `options.extras` resolved. */
  extras: Extra[];
  returnOf?: string;
};

/** What TCG reported of a shipment it made. `short` is its short reference, which a return names; `dropOffPin`, the code for dropping it at a locker, when the reply carried one. */
export type Booked = {
  id: number;
  tracking: string;
  short: string;
  rate?: number;
  status?: string;
  estimate?: { from: string; to: string };
  service?: { code: string; name: string };
  dropOffPin?: string;
};

/**
 * Where a locker booking's reply may carry the code for dropping the parcel
 * off. TCG's docs don't name the field for this API; its older locker API
 * called it `pincode`. Read defensively until a real booking shows which.
 */
const PIN_FIELDS = ["pincode", "pin_code", "pin", "drop_off_pin", "dropoff_pin", "deposit_pin", "collection_pin"];

const pinIn = (s: Record<string, unknown>) => {
  for (const k of PIN_FIELDS) {
    const v = s[k];
    if ((typeof v === "string" && /^\w{3,20}$/.test(v)) || (typeof v === "number" && Number.isSafeInteger(v))) return String(v);
  }
  return undefined;
};

/**
 * What came of asking TCG for a waybill: made; refused, so nothing was made
 * and staff can correct it and try again; or unknown (no answer, a server
 * error, an answer that can't be read), when it may have been made.
 */
type BookResult = { kind: "booked"; shipment: Booked } | { kind: "refused"; error: string } | { kind: "unknown"; error: string };

/** A shipment's facts from a TCG reply (the shipment itself, as POST and GET /shipments return it), or null. */
function readShipment(x: unknown): Booked | null {
  const s = x as Record<string, unknown> | null;
  if (!s || typeof s !== "object" || typeof s.id !== "number" || !(s.id > 0)) return null;
  const short = str(s.short_tracking_reference);
  const tracking = str(s.custom_tracking_reference) || short;
  if (!tracking) return null;
  const pin = pinIn(s);
  return {
    id: s.id,
    tracking,
    short: short || tracking,
    ...(typeof s.rate === "number" ? { rate: Math.round(s.rate * 100) } : {}),
    ...(typeof s.status === "string" ? { status: s.status } : {}),
    ...estimateOf(s.estimated_delivery_from, s.estimated_delivery_to),
    ...(str(s.service_level_code) ? { service: { code: str(s.service_level_code), name: str(s.service_level_name) || str(s.service_level_code) } } : {}),
    ...(pin ? { dropOffPin: pin } : {}),
  };
}

/** The reference a waybill carries at TCG: the order's, with "-R" for its return, so the two are never confused. */
export const tcgReference = (ref: string, direction: Direction) => (direction === "return" ? `${ref}-R` : ref);

const shopParty = (c: ShopContact) => ({ name: SHOP.name, mobile_number: c.phone, email: c.email });

/**
 * The customer's end of a waybill: the recipient when the order goes to
 * someone else, otherwise the customer. The Courier Guy emails how to collect
 * from a locker, and a recipient gives no email, so a locker gift carries the
 * customer's email beside the recipient's name and mobile, for them to pass on.
 */
const customerContact = (b: Pick<Booking, "contact" | "recipient" | "to">) =>
  b.recipient
    ? { name: b.recipient.name, mobile_number: b.recipient.phone, ...(b.to.kind === "locker" ? { email: b.contact.email } : {}) }
    : { name: `${b.contact.firstName} ${b.contact.lastName}`, mobile_number: b.contact.phone, email: b.contact.email };

/**
 * Where a waybill goes from and to: from the shop (or any locker it drops the
 * parcel at) to the customer's door or locker; for a return, from their door
 * (or any locker they drop it at) back to the shop.
 */
const route = (direction: Direction, handover: Handover, to: Place): { from: Place; to: Place } =>
  direction === "out"
    ? { from: handover === "dropoff" ? DROP_OFF : SHOP_PLACE, to }
    : { from: to.kind === "locker" ? DROP_OFF : to, to: SHOP_PLACE };

/**
 * The fields every price and booking of a waybill shares: route, parcels,
 * cover, the collection day and hours, and the extras. Through a locker, TCG
 * takes no declared value or extras, and nobody collects from an address.
 */
function waybill(b: Pick<Booking, "direction" | "to" | "handover" | "parcels" | "service" | "options" | "extras">) {
  const { from, to } = route(b.direction, b.handover, b.to);
  const locker = viaLocker(from, to);
  const declared = locker ? 0 : wholeRands(b.service.cover ?? 0);
  const { collectionDate, after, before } = from.kind === "locker" ? NO_OPTIONS : b.options;
  const extras = locker ? [] : b.extras;
  return {
    ...legs(from, to),
    parcels: b.parcels.map((p) => ({ ...parcelOf(p), parcel_description: "Photo gifts" })),
    ...(declared > 0 ? { declared_value: declared } : {}),
    // Midnight in the shop's time zone, so the date is the shop's, not UTC's.
    ...(collectionDate ? { collection_min_date: `${collectionDate}T00:00:00+02:00` } : {}),
    ...(after ? { collection_after: after } : {}),
    ...(before ? { collection_before: before } : {}),
    opt_in_rates: extras.filter((e) => e.kind === "flat").map((e) => e.id),
    opt_in_time_based_rates: extras.filter((e) => e.kind === "timed").map((e) => e.id),
  };
}

/** Statuses that say TCG didn't make the waybill at all, whatever was sent. */
const NOT_MADE = new Set([400, 401, 403, 404, 405, 412, 422, 423, 429]);

/**
 * Books the waybill (POST /shipments) by the service's code, not its id: a
 * quoted id expires after five minutes, and TCG prices the shipment again
 * when it is made. Without a collection day, the courier collects on its
 * next round.
 *
 * TCG documents no idempotency key, so this is never retried here: the
 * caller holds the order while it runs and treats `unknown` as possibly made.
 */
export async function createShipment(b: Booking): Promise<BookResult> {
  if (!courierReady()) return { kind: "refused", error: "The Courier Guy isn’t set up (TCG_API_KEY)." };
  const out = b.direction === "out";
  const shop = await shopContact();
  const reply = await tcg("/shipments", {
    method: "POST",
    timeout: 30_000,
    body: {
      ...waybill(b),
      collection_contact: out ? shopParty(shop) : customerContact(b),
      delivery_contact: out ? customerContact(b) : shopParty(shop),
      ...(b.to.kind === "door" && b.to.address.notes ? { [out ? "special_instructions_delivery" : "special_instructions_collection"]: b.to.address.notes } : {}),
      service_level_code: b.service.code,
      customer_reference: tcgReference(b.ref, b.direction),
      customer_reference_name: out ? "Order no." : "Return of order",
      mute_notifications: false,
      ...(out ? {} : { is_return: true, short_tracking_reference: b.returnOf }),
    },
  });
  if (!reply) return { kind: "unknown", error: "The Courier Guy didn’t answer in time." };
  if (reply.status === 200 || reply.status === 201) {
    const shipment = readShipment(reply.body);
    return shipment ? { kind: "booked", shipment } : { kind: "unknown", error: "The Courier Guy accepted it, but its answer couldn’t be read." };
  }
  if (NOT_MADE.has(reply.status)) return { kind: "refused", error: reply.message || `The Courier Guy refused it (${reply.status}).` };
  return { kind: "unknown", error: reply.message || `The Courier Guy had a problem (${reply.status}).` };
}

/** A service as staff are shown it before booking: TCG's price for exactly this waybill, and its dates. */
export type Priced = { code: string; name: string; price: number; collection: string | null; delivery: { from: string; to: string } | null };

/** What TCG would charge for this waybill, each service, cheapest first; or why it can't say. */
export async function priceWaybill(b: Pick<Booking, "direction" | "to" | "handover" | "parcels" | "service" | "options" | "extras">): Promise<{ ok: true; services: Priced[] } | { error: string }> {
  const reply = await tcg("/rates", { method: "POST", body: waybill(b) });
  if (!reply) return { error: "The Courier Guy didn’t answer. Try again." };
  if (reply.status !== 200) return { error: reply.message || `The Courier Guy refused it (${reply.status}).` };
  const body = reply.body as { rates?: unknown; no_rates_reason?: unknown };
  const services = (Array.isArray(body?.rates) ? body.rates : []).flatMap((r): Priced[] => {
    const { rate, service_level: s } = (r ?? {}) as { rate?: unknown; service_level?: Record<string, unknown> };
    if (!s || typeof s.code !== "string" || typeof rate !== "number") return [];
    const from = str(s.delivery_date_from);
    const to = str(s.delivery_date_to);
    return [{ code: s.code, name: str(s.name) || s.code, price: Math.round(rate * 100), collection: str(s.collection_date) || null, delivery: from && to ? { from, to } : null }];
  });
  if (services.length === 0) return { error: str(body?.no_rates_reason) || "The Courier Guy has no service for this." };
  return { ok: true, services: services.sort((a, c) => a.price - c.price) };
}

/** The account's extras for a waybill to or from this door, collected from an address (`/rates/opt-in`), with their charges in cents. None through a locker. */
export async function accountExtras(direction: Direction, address: Address): Promise<{ ok: true; extras: Extra[] } | { error: string }> {
  const { from, to } = route(direction, "collect", { kind: "door", address });
  const reply = await tcg("/rates/opt-in", { method: "POST", body: legs(from, to) });
  if (!reply) return { error: "The Courier Guy didn’t answer. Try again." };
  if (reply.status !== 200) return { error: reply.message || `The Courier Guy refused it (${reply.status}).` };
  const body = reply.body as { opt_in_rates?: unknown; opt_in_time_based_rates?: unknown };
  const read = (list: unknown, kind: Extra["kind"]) =>
    (Array.isArray(list) ? list : []).flatMap((x): Extra[] => {
      const e = x as Record<string, unknown>;
      if (typeof e?.id !== "number" || typeof e.charge_value !== "number" || !str(e.name).trim()) return [];
      const applies = e.type === "collection" || e.type === "delivery" ? e.type : null;
      return [{ id: e.id, kind, name: str(e.name).trim(), charge: Math.round(e.charge_value * 100), applies }];
    });
  return { ok: true, extras: [...read(body?.opt_in_time_based_rates, "timed"), ...read(body?.opt_in_rates, "flat")] };
}

/** A waybill on the account, as TCG lists it. */
export type Listed = Booked & { reference: string; created: string; isReturn: boolean };

const tcgTime = (d: Date) => d.toISOString().replace("T", " ").replace(/\.\d+Z$/, "+00:00");

/**
 * Every waybill the account made between `from` and `until`, however it was
 * booked (here or in TCG's portal), up to `max`; null when TCG couldn't be
 * asked. TCG has no documented filter on the customer reference, so callers
 * match it here.
 */
export async function listShipments(from: Date, until: Date, max = 1000): Promise<Listed[] | null> {
  const found: Listed[] = [];
  for (let offset = 0; offset < max; offset += 100) {
    const q = new URLSearchParams({ date_filter: "time_created", start_date: tcgTime(from), end_date: tcgTime(until), limit: "100", offset: String(offset) });
    const reply = await tcg(`/shipments?${q}`);
    if (!reply || reply.status !== 200) return null;
    // { shipments: [...], count }
    const list = (reply.body as { shipments?: unknown } | null)?.shipments;
    if (!Array.isArray(list)) return null;
    for (const x of list) {
      const s = x as Record<string, unknown>;
      const shipment = readShipment(s);
      if (shipment) found.push({ ...shipment, reference: str(s.customer_reference), created: str(s.time_created), isReturn: s.is_return === true });
    }
    if (list.length < 100) break;
  }
  return found;
}

/** The waybills TCG made for an order (or its return) in the window given: for settling a booking whose outcome was unknown. */
export async function findShipments(ref: string, direction: Direction, from: Date, until: Date): Promise<Booked[] | null> {
  const listed = await listShipments(from, until);
  const reference = tcgReference(ref, direction);
  return listed && listed.filter((s) => s.reference === reference);
}

/** Every https link anywhere in a reply: TCG's proof-of-delivery replies are documented only as "signed POD images (and other metadata)". */
const linksIn = (x: unknown, found = new Set<string>()): Set<string> => {
  if (typeof x === "string" && /^https:\/\/\S+$/.test(x)) found.add(x);
  else if (x && typeof x === "object") for (const v of Object.values(x)) linksIn(v, found);
  return found;
};

/**
 * A delivered waybill's proof of delivery: the files the driver captured
 * (photos and PDFs, signed links) and TCG's digital POD, a PDF of the
 * delivery's details. Read from TCG on request; the links expire.
 */
export async function proofOfDelivery(tracking: string): Promise<{ ok: true; photos: string[]; pdfs: string[]; digital: string | null } | { error: string }> {
  const ref = encodeURIComponent(tracking);
  const [files, digital] = await Promise.all([tcg(`/shipments/pod/images?tracking_reference=${ref}`), tcg(`/shipments/digital-pod?tracking_reference=${ref}`)]);
  if (!files && !digital) return { error: "The Courier Guy didn’t answer. Try again." };
  const links = files?.status === 200 ? [...linksIn(files.body)] : [];
  const isPdf = (u: string) => /\.pdf(\?|$)/i.test(u);
  const digitalUrl = digital?.status === 200 ? ([...linksIn(digital.body)][0] ?? null) : null;
  if (!links.length && !digitalUrl) {
    const why = digital?.status === 200 || !digital ? files?.message : digital.message;
    return { error: why || "The Courier Guy has no proof of delivery for this waybill yet." };
  }
  return { ok: true, photos: links.filter((u) => !isPdf(u)), pdfs: links.filter(isPdf), digital: digitalUrl };
}

/** One line of the account's billing, as TCG records it: a charge (negative), its reversal, a payment… Cents. */
export type Charge = {
  id: number;
  date: string;
  type: string;
  amount: number;
  shipmentId: number | null;
  reversed: boolean;
  invoiceId: number | null;
  creditNoteId: number | null;
};

/**
 * The account's billing lines from `since` on, newest first (TCG lists them
 * newest first and takes no date range here, so pages are read until one
 * passes `since`); null when TCG couldn't be asked.
 */
export async function billingSince(since: Date, maxPages = 20): Promise<Charge[] | null> {
  const found: Charge[] = [];
  for (let page = 0; page < maxPages; page++) {
    const q = new URLSearchParams({ order_by: "transaction_date", order: "DESC", limit: "100", offset: String(page * 100) });
    const reply = await tcg(`/billing/transactions?${q}`);
    if (!reply || reply.status !== 200) return null;
    // { transactions: [...], count }
    const list = (reply.body as { transactions?: unknown } | null)?.transactions;
    if (!Array.isArray(list)) return null;
    for (const x of list) {
      const t = x as Record<string, unknown>;
      if (typeof t.id !== "number" || typeof t.amount !== "number") continue;
      const id = (v: unknown) => (typeof v === "number" && v > 0 ? v : null);
      found.push({
        id: t.id,
        date: str(t.transaction_date),
        type: str(t.type),
        amount: Math.round(t.amount * 100),
        shipmentId: id(t.shipment_id),
        reversed: t.has_been_reversed === true,
        invoiceId: id(t.invoice_id),
        creditNoteId: id(t.credit_note_id),
      });
    }
    const last = found.at(-1);
    if (list.length < 100 || (last && Date.parse(last.date) < since.getTime())) break;
  }
  return found.filter((c) => Date.parse(c.date) >= since.getTime());
}

/** TCG's account statement for the days given (`YYYY-MM-DD`), as a signed PDF link good for seven days. */
export async function statementPdf(from: string, to: string): Promise<{ url: string } | { error: string }> {
  const reply = await tcg(`/billing/statements?${new URLSearchParams({ start_date: from, end_date: to, pdf: "true" })}`);
  if (!reply) return { error: "The Courier Guy didn’t answer. Try again." };
  if (reply.status !== 200) return { error: reply.message || `The Courier Guy refused it (${reply.status}).` };
  // { url, filename, bucket, file_size, expiry_duration }
  const url = (reply.body as { url?: unknown } | null)?.url;
  return typeof url === "string" && /^https:\/\/\S+$/.test(url) ? { url } : { error: "The Courier Guy’s answer had no link in it." };
}

/** A signed link to the waybill PDF (or the parcel stickers), good for 24 hours, or why not. */
export async function shipmentLabel(id: number, kind: "waybill" | "stickers"): Promise<{ url: string } | { error: string }> {
  const reply = await tcg(`/shipments/label${kind === "stickers" ? "/stickers" : ""}?id=${encodeURIComponent(id)}`);
  if (!reply) return { error: "The Courier Guy didn’t answer. Try again." };
  if (reply.status !== 200) return { error: reply.message || `The Courier Guy refused it (${reply.status}).` };
  // { url, filename, bucket, file_size, expiry_duration }
  const url = (reply.body as { url?: unknown } | null)?.url;
  return typeof url === "string" && /^https:\/\/\S+$/.test(url) ? { url } : { error: "The Courier Guy’s answer had no link in it." };
}

/** Cancels a waybill. TCG reverses its charges only if the parcel hasn't been collected. */
export async function cancelShipment(tracking: string): Promise<{ ok: true } | { error: string }> {
  const reply = await tcg("/shipments/cancel", { method: "POST", body: { tracking_reference: tracking } });
  if (!reply) return { error: "The Courier Guy didn’t answer. Check its portal before trying again." };
  return reply.status === 200 ? { ok: true } : { error: reply.message || `The Courier Guy refused it (${reply.status}).` };
}

/** A shipment's status and its events, newest first, as TCG's tracking reports them; null when they can't be had or read. */
export async function trackShipment(tracking: string): Promise<{ status: string; events: TrackingEvent[]; estimate?: { from: string; to: string } } | null> {
  const reply = await tcg(`/tracking/shipments?tracking_reference=${encodeURIComponent(tracking)}`);
  if (!reply || reply.status !== 200) {
    console.error("Courier tracking not read", tracking, reply?.status, reply?.message);
    return null;
  }
  // { shipments: [{ status, tracking_events, shipment_estimated_delivery_from, … }], tracking_steps }
  const shipments = (reply.body as { shipments?: unknown } | null)?.shipments;
  const s = (Array.isArray(shipments) ? shipments[0] : null) as Record<string, unknown> | null;
  if (!s || typeof s.status !== "string") {
    console.error("Courier tracking unreadable", tracking);
    return null;
  }
  const events = (Array.isArray(s.tracking_events) ? s.tracking_events : [])
    .map((e: Record<string, unknown>): TrackingEvent => ({ at: str(e?.date), status: str(e?.status), message: str(e?.message), location: str(e?.location) }))
    .filter((e) => e.at && e.status && !Number.isNaN(Date.parse(e.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { status: s.status, events, ...estimateOf(s.shipment_estimated_delivery_from, s.shipment_estimated_delivery_to) };
}
