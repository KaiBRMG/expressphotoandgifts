import type { RefundPlan } from "./refunds";
import type { Saving } from "@/lib/catalog/campaigns";
import { orderWhat } from "@/lib/catalog/purchase";
import type { Taken } from "@/lib/catalog/stock";
import type { BoxId, Parcel, SizedParcel } from "./boxes";
import { addressLine, readAddress, readContact, readRecipient, type Address, type Contact, type Recipient } from "./details";

/**
 * An order as the browser hands it over and as the shop keeps it in
 * Firestore (`orders/{ref}`). The browser says what was chosen and where each
 * photo is; the server prices it from the catalogue, never from the browser.
 */

/** One place's file in Cloudinary: the original upload, or the customer's edited render of it. */
export type PlacedFile = { slot: number; label: string; publicId: string; version: number; edited: boolean };

/** One unit's photos and words, or every unit's when they are the same on all. */
export type LineSet = { files: PlacedFile[]; words: string };

/** A frame taken without a print, or with a print the shop is to quote for. */
export type FrameChoice = { empty: boolean; quote: boolean };

export type LineInput = {
  sku: string;
  quantity: number;
  sets: LineSet[];
  frame?: FrameChoice;
  /** The customer's note to the shop about this line: read by staff, never printed; on a wrapped line, the words for the gift tag too. */
  note: string;
  /** Every unit of the line is to be gift wrapped (`lib/catalog/wrap.ts`). */
  wrap?: boolean;
};


/** A price for a service, VAT inclusive, and the order's value declared to the courier for it, both in cents. */
export type Cover = { price: number; cover: number };

/**
 * A courier service as offered at checkout: its price with the cover that
 * costs nothing (`FREE_COVER`; none for a service through a locker), and
 * when the order is worth more, the price of insuring its full value (null
 * when that costs no more, or isn't offered), on another service when
 * `full.code` names one (door-to-door Economy, for a locker drop-off).
 */
export type DeliveryOption = { code: string; name: string; description: string | null; full: (Cover & { code?: string }) | null } & Cover;

/** The courier's services to an address, or why there are none. */
export type Quote = { ok: true; options: DeliveryOption[] } | { ok: false; reason: "not-set-up" | "no-service" | "unavailable" };

/**
 * The service an order pays for: the price paid, the value declared to the
 * courier (what booking sends as `declared_value`) and the parcels checkout
 * packed the cart into and quoted, which the booking form starts from.
 * Orders from before cover lack it; orders from before packing name only the
 * box they were quoted in (`box`), and older ones neither.
 */
export type Service = { code: string; name: string; description: string | null; price: number; cover?: number; parcels?: SizedParcel[]; box?: BoxId };

/**
 * The Courier Guy locker an order is delivered to, as TCG listed it when the
 * order was priced (`findLockers` in `lib/checkout/courier.ts`): its id (`CG653`), and its
 * name, address and hours as the customer chose it, kept so the order reads
 * the same whatever TCG later changes.
 */
export type Locker = { id: string; name: string; address: string; city: string; province: string; hours: string | null; directions: string | null };

/** A locker as the customer chooses it: the facts the order keeps, how far it is from them (km, when they gave their location), and its compartments ("V4-S"…). */
export type LockerChoice = Locker & { distance: number | null; sizes: string[] };

/** "162 Scott Street, Scottburgh": where a locker is. The town once, though TCG's address often ends with it already. */
export const lockerWhere = (l: Pick<Locker, "address" | "city">) => {
  const address = l.address.trim();
  const city = l.city.trim();
  const named = city && address.split(",").some((part) => part.trim().toLowerCase() === city.toLowerCase());
  return [address, named ? "" : city].filter(Boolean).join(", ");
};

/** "Scottburgh Motors, 162 Scott Street, Scottburgh": a locker in one line. */
export const lockerLine = (l: Pick<Locker, "name" | "address" | "city">) => [l.name, lockerWhere(l)].filter(Boolean).join(", ");

/**
 * Collect, or courier to a door or a locker: as the browser chooses it. A
 * door delivery names its service's code and whether to insure the full
 * value; a locker delivery names the locker (its id), and has one service,
 * which the server picks.
 */
export type FulfilmentInput =
  | { method: "collect" }
  | { method: "courier"; to?: "door"; address: Address; recipient: Recipient | null; service: string; insure: boolean }
  | { method: "courier"; to: "locker"; locker: string; recipient: Recipient | null };

/** Sent by The Courier Guy, with the service as priced. `recipient` is absent on orders from before it existed. */
type Sent = { method: "courier"; recipient?: Recipient | null; service: Service };

/** To the customer's door. Orders from before lockers have no `to`. */
export type DoorFulfilment = Sent & { to?: "door"; address: Address };

/** To a Courier Guy locker, where the recipient collects it with TCG's PIN. Never insured: TCG's lockers take no declared value. */
export type LockerFulfilment = Sent & { to: "locker"; locker: Locker };

/** Collect, or courier to a door or a locker. */
export type Fulfilment = { method: "collect" } | DoorFulfilment | LockerFulfilment;

/** Where a courier order goes, in one line: the door's address and province, or the locker with its id. Every view and record of it uses this. */
export const destinationLine = (f: DoorFulfilment | LockerFulfilment) =>
  f.to === "locker" ? `${lockerLine(f.locker)} (Courier Guy locker ${f.locker.id})` : `${addressLine(f.address)}, ${f.address.province}`;

/** The province a courier order goes to: the door's, or the locker's as TCG names it. */
export const destinationProvince = (f: DoorFulfilment | LockerFulfilment) => (f.to === "locker" ? f.locker.province : f.address.province);

/**
 * The order's value declared to the courier at no charge (cents): TCG charged
 * no insurance up to R1,000 when this was written. Only a starting point:
 * every price shown comes from TCG's own quote at the value declared.
 */
export const FREE_COVER = 100_000;

/**
 * How a parcel reaches The Courier Guy: the shop drops it at any of its
 * lockers (`dropoff`, the default, on TCG's cheaper locker rates), or TCG's
 * driver collects it from the shop (`collect`).
 */
export type Handover = "dropoff" | "collect";

/**
 * Whether the shop may drop an order off at a locker rather than have it
 * collected: always for a locker delivery; for a door delivery only on an
 * Economy service with no more than the free cover declared, since TCG's
 * locker-to-door service is Economy and takes no declared value, so the
 * customer would lose a faster service or the insurance they paid for.
 */
export const canDropOff = (f: Fulfilment) => f.method === "courier" && (f.to === "locker" || mayGoViaLocker(f.service));

/** Whether a door service may travel through a locker, without courier cover: Economy with no more than the free cover declared. Checkout tells the customer so (`coverText`). */
export const mayGoViaLocker = (s: { code: string; cover?: number }) => (isDropOffCode(s.code) || isEconomyCode(s.code)) && (s.cover ?? 0) <= FREE_COVER;

/** How a packed order goes to the courier: packs saved before drop-offs were collected. */
export const handoverOf = (p: Pick<Packed, "handover"> | undefined): Handover => p?.handover ?? "collect";

/** How a packed order goes to the courier, in the staff's log and views: "Packed …, to drop at a locker". */
export const HANDOVER_TEXT: Record<Handover, string> = { dropoff: "to drop at a locker", collect: "for the courier to collect" };

/** TCG's Economy road services, door to door (ECO, ECOR, ECORR). */
export const isEconomyCode = (code: string) => /^ECO/.test(code);

/** TCG's services from a locker (locker-to-door, locker-to-locker): priced on the shop dropping the parcel off. */
export const isDropOffCode = (code: string) => /^L2[DL]/.test(code);

/** Whether the order's delivery was priced on the shop dropping it at a locker, so a collection costs the shop more than the customer paid. */
export const pricedForDropOff = (f: Fulfilment) => f.method === "courier" && isDropOffCode(f.service.code);

export type OrderInput = {
  ref: string;
  /** The browser's secret for this ref (`ORDER_KEY`): only it can replace the order while unpaid. */
  key: string;
  contact: Contact;
  fulfilment: FulfilmentInput;
  lines: LineInput[];
  /** The total the customer was shown, in cents: if the server's differs, they see the new one before paying. */
  shownTotal: number;
  /** The one-time code the customer entered (`lib/campaignCodes.ts`), or null. */
  code: string | null;
  /** The policies the customer ticked to agree to (`POLICIES_VERSION`), or "" when they didn't. */
  accepted: string;
};

export type OrderLine = {
  sku: string;
  slug: string;
  name: string;
  variant: string | null;
  /** Cents each, VAT inclusive, from the catalogue when the order was placed, after any price deal. */
  price: number;
  /** The catalogue's price each, when a price deal took `price` below it. */
  base?: number;
  /** What the whole line came to after every deal (item deals and its share of a spend threshold), when that is less than price × quantity: what refunding it alone gives back. */
  paid?: number;
  quantity: number;
  /** One set when the units are the same, one per unit otherwise; empty for a line that takes nothing. */
  sets: LineSet[];
  frame?: FrameChoice;
  /** Trimmed; absent when the customer left none. On a wrapped line, what goes on the gift tag. */
  note?: string;
  /** Cents charged to gift wrap each unit, when the customer ticked it: the line's units are all wrapped, and it is not part of `price`, `paid` or any deal. */
  wrap?: number;
};

export type OrderStatus = "pending" | "paid";

/** Where a paid order is in the shop: just in, being made, ready (to collect or to send), and gone. Staff move an order between these. */
export const STAGES = ["new", "making", "ready", "done"] as const;
/** Those, or `cancelled`: refunded in full before it left the shop (`lib/admin/refunds.ts`), the one way there, and the end of it. */
export type OrderStage = (typeof STAGES)[number] | "cancelled";

/** A stage in the shop's words, which differ for an order collected and one sent. */
export const stageLabel = (stage: OrderStage, method: Fulfilment["method"]) =>
  ({
    new: "New",
    making: "Being made",
    ready: method === "collect" ? "Ready to collect" : "Ready to send",
    done: method === "collect" ? "Collected" : "Sent",
    cancelled: "Cancelled",
  })[stage];

/** What the customer paid for: the order as it stood when they pressed Pay. */
export type Snapshot = Pick<Order, "contact" | "fulfilment" | "lines" | "subtotal" | "discount" | "savings" | "code" | "delivery" | "total">;

/**
 * One press of Pay (`orders/{ref}/attempts/{id}`): the order frozen as it was
 * then, under the ID PayFast carries as `m_payment_id`. The customer can go on
 * changing the order, but a payment always pays for its own attempt.
 */
export type Attempt = Snapshot & { id: string; ref: string; createdAt: string; terms?: Agreed };

/** The version of the shop's policies (`lib/legal.ts`) a customer ticked to agree to before paying, and when. */
export type Agreed = { version: string; at: string };

/** A PayFast notice's facts: which attempt it is for (`m_payment_id`), PayFast's payment, and the amounts in rands ("123.45"). */
export type Notice = { attempt: string; pfPaymentId: string; status: string; amountGross: string; amountFee: string; amountNet: string };

/**
 * The payment that paid an order, as its notice reported it. `at` is when the
 * shop recorded it, which for `acceptedBy` (a payment staff accepted from
 * PayFast's history, found there by definition) is later than PayFast took it.
 */
export type Payment = Notice & { provider: "payfast"; at: string; acceptedBy?: string };

/**
 * What became of a notice: paid the order, or why it didn't. `missed` and
 * `no-record` come from the daily check against PayFast's transaction history,
 * not a notice: PayFast took a payment whose notice never arrived, or the
 * order is paid but PayFast's history has no such payment. `refund` is a
 * refund PayFast made that the order doesn't record, and `unconfirmed` an
 * attempt PayFast's window reported paid with no payment to show for it.
 */
export type NoticeOutcome = "paid" | "duplicate" | "mismatch" | "not-complete" | "unknown-attempt" | "refused" | "missed" | "no-record" | "refund" | "unconfirmed";

/** Every PayFast notice that reached an order (`orders/{ref}/notices/{id}`), whatever came of it. */
export type NoticeRecord = Notice & { at: string; outcome: NoticeOutcome; reason?: string };

/** Something about an order the shop must look at by hand, such as a payment that didn't match. */
export type Issue = { at: string; text: string };

/** Units of one line given back, by the line's place in the order, and what they came to after its deals. Cents. */
export type RefundLine = { line: number; sku: string; quantity: number; amount: number };

/**
 * Money given back on an order (`lib/checkout/refunds.ts`), always through
 * PayFast to what the customer paid with: by the shop through PayFast's API
 * (`via: "payfast"`), or in PayFast's dashboard and recorded here
 * (`"dashboard"`). Refunds from before the reason and lines were kept carry
 * only the amount and note. Cents.
 */
export type Refund = {
  at: string;
  by: string;
  amount: number;
  note: string;
  reason?: string;
  lines?: RefundLine[];
  delivery?: number;
  keep?: { amount: number; note: string } | null;
  /** The shop's words to the customer, as their refund email gave them. */
  message?: string;
  via?: "payfast" | "dashboard";
};

/** Who did what to an order in the admin. */
export type LogEntry = { at: string; by: string; text: string };

/** Whether an order email went. */
export type EmailSent = { at: string; ok: boolean; error?: string };

export type Order = {
  ref: string;
  /** Unguessable: what the receipt page asks for alongside the ref. */
  token: string;
  status: OrderStatus;
  contact: Contact;
  fulfilment: Fulfilment;
  lines: OrderLine[];
  /** Cents: the lines at their prices. */
  subtotal: number;
  /** What item deals and spend thresholds took off the subtotal; absent before campaigns, or with none. */
  discount?: number;
  /** Every campaign saving, every stage, as priced when Pay was pressed (`lib/catalog/campaigns.ts`). */
  savings?: Saving[];
  /** The one-time code (normalised, `lib/campaignCodes.ts`) whose deal is in these savings; used up when the order is paid. Absent when none, or when the code saved nothing on this order. */
  code?: string;
  delivery: number;
  /** Subtotal, less discount, plus gift wrapping (`wrapTotal`), plus delivery. */
  total: number;
  /** The signed-in customer who placed it, if any. */
  uid: string | null;
  /** SHA-256 of the browser's key: whoever first saved the ref. Never leaves the server. */
  claim?: string;
  createdAt: string;
  updatedAt: string;
  /** How many times Pay was pressed: the last attempt's number. */
  attempts?: number;
  /** Set once paid: the payment, when, and where the shop has got to with it. */
  payment?: Payment;
  paidAt?: string;
  /** When the customer's photos were deleted from Cloudinary (by them, with their account, or by the clean-up of a guest order). The lines keep their file records. */
  photosDeletedAt?: string;
  stage?: OrderStage;
  /** When staff moved it to each stage, latest move kept; for the customer's tracking. Orders from before it was kept have none. */
  stagedAt?: Partial<Record<OrderStage, string>>;
  /** A collection order's six-digit pick-up code, made when it first goes to Ready (`lib/admin/orders.ts`): in the ready email, and on the admin's order page to check at the counter. Kept for good once made, so a resend says the same code. */
  collectCode?: string;
  /** True while something on the order waits for the shop to look at it (`issues`). */
  flagged?: boolean;
  issues?: Issue[];
  refunds?: Refund[];
  /**
   * A refund asked of PayFast's API whose answer is still to be recorded:
   * `sending` while the request is out, `unknown` when PayFast's answer
   * couldn't be read. `before` is what PayFast had refunded on the payment
   * when it was asked, so its total afterwards settles whether it went. No
   * other refund is made while it stands.
   */
  refunding?: { state: "sending" | "unknown"; at: string; by: string; before: number; plan: RefundPlan; note: string };
  emails?: { shop?: EmailSent; customer?: EmailSent; shipped?: EmailSent; ready?: EmailSent; refund?: EmailSent };
  log?: LogEntry[];
  /** What paying took out of tracked stock; absent on orders paid before stock was kept, or that took none. */
  stock?: Taken;
  /** The parcels staff packed a courier order into, saved when they marked it ready to send. The next courier booking sends exactly these. */
  packed?: Packed;
  /** The courier waybill, once staff book one. */
  shipment?: Shipment;
  /** A return of the delivered waybill, back to the shop, once staff book one. */
  returnShipment?: Shipment;
  /** The policies agreed to at the last press of Pay; absent on orders from before checkout asked. */
  terms?: Agreed;
  /** PayFast's Onsite window told the customer this attempt was paid (`reportPaid`). Never marks it paid; it only stops Pay being offered again until the notice comes, or `REPORTED_HOLD_MS` passes. */
  reportedPaid?: { attempt: string; at: string };
  /** PayFast's own word on the order's card payment, when staff last asked ("Check with PayFast"). */
  payfastCheck?: { at: string; by: string; pfPaymentId: string; status: string; amount: number | null; bankMessage: string } | { at: string; by: string; pfPaymentId: string; error: string };
};

/** The boxes and weights an order was packed into, how it goes to the courier, and who saved them, when. */
export type Packed = { parcels: SizedParcel[]; at: string; by: string; handover?: Handover };

/**
 * The Courier Guy's waybill for an order. `booking` while the request is with
 * the courier; `unknown` when it may or may not have been made (a timeout, a
 * server error, a reply that couldn't be read), which staff must settle in
 * TCG's portal before booking again, or a second driver and charge follow.
 */
type ShipmentState = "booking" | "booked" | "unknown" | "failed" | "cancelled";

/** A collection day (`YYYY-MM-DD`) and hours (`HH:MM`), and the account's paid extras, as a waybill was booked with them. Unset ones are left out. */
export type ShipmentOptions = { collectionDate?: string; after?: string; before?: string; extras?: { id: number; name: string; charge: number }[] };

/** One tracking event as the courier reported it. */
export type TrackingEvent = { at: string; status: string; message: string; location: string };

export type Shipment = {
  state: ShipmentState;
  /** When booking started, and who pressed it. */
  at: string;
  by: string;
  /** As booked; a waybill booked before parcels kept their size has only the box and weight. */
  parcels: (SizedParcel | Parcel)[];
  /** The courier's shipment id: what the waybill PDF and webhooks name. */
  id?: number;
  /** The tracking reference on the waybill, as the customer is given it. */
  tracking?: string;
  /** TCG's short reference for it, which a return names. */
  short?: string;
  /** The service it was booked on: for a return, the one staff chose; outbound, the order's own, or the locker service for how it was handed over. Absent on waybills booked before it was kept. */
  service?: { code: string; name: string };
  /** Dropped at a locker by the shop, or collected by the courier. Absent on waybills booked before drop-offs: collected. */
  handover?: Handover;
  /** The code TCG gave for dropping the parcel at a locker, when its booking reply carried one. */
  dropOffPin?: string;
  /** What staff chose beyond the boxes, as booked. */
  options?: ShipmentOptions;
  /** What the courier charged the shop, cents VAT inclusive, as it reported on booking. */
  rate?: number;
  /** The courier's status ("collected", "delivered"…) and its latest events, newest first. */
  status?: string;
  events?: TrackingEvent[];
  estimate?: { from: string; to: string };
  /** Why booking failed, in the courier's words. */
  error?: string;
  /** When its status was last read from the courier. */
  checkedAt?: string;
  /** True from booking until the courier reports a final status or it is cancelled: what the daily check reads. */
  open?: boolean;
};

/** The Courier Guy's statuses after which the parcel has left the shop. */
const LEFT_SHOP = new Set([
  "collected",
  "at-hub",
  "manifested",
  "ready-for-dispatch",
  "in-transit",
  "at-destination-hub",
  "inbound-customs-and-vat",
  "delivery-scheduled",
  "delivery-assigned",
  "delivery-unassigned",
  "delivery-rejected",
  "out-for-delivery",
  "delivery-exception",
  "delivery-failed-attempt",
  "in-locker",
  "ready-for-pickup",
  "collect-and-return-to-hub",
  "return-to-hub",
  "returned-to-hub",
  "on-hold",
  "on-hold-internal",
  "under-query",
  "damaged",
  "floor-check",
  "delivered",
  "collected-from-locker",
  "returned-to-sender",
  "undeliverable",
]);

export const hasLeftShop = (status: string | undefined) => status !== undefined && LEFT_SHOP.has(status);

/** The recipient has the parcel: delivered at the door, or collected from the locker (`collected-from-locker`, TCG's last status for a locker delivery). */
export const isDelivered = (status: string | undefined) => status === "delivered" || status === "collected-from-locker";

/** "out-for-delivery" as "Out for delivery": a courier status as staff read it. */
export const statusText = (status: string) => (status.charAt(0).toUpperCase() + status.slice(1)).replace(/-/g, " ");

/** Statuses after which nothing more happens to a waybill. */
export const FINAL_STATUSES = new Set(["delivered", "collected-from-locker", "cancelled", "returned-to-sender", "undeliverable", "failed", "approval-rejected", "payment-failed", "quote-expired"]);

/**
 * The final statuses of a waybill that ended with no parcel on the road
 * (cancelled on TCG's side, or never made), as the state the order then
 * keeps: no waybill stands, so staff can book again. A parcel returned or
 * undeliverable still exists, and stays booked, flagged.
 */
export const ENDED: Record<string, ShipmentState> = { cancelled: "cancelled", failed: "failed", "approval-rejected": "failed", "payment-failed": "failed", "quote-expired": "failed" };

/**
 * The parcel's own troubles, in the customer's words: what they're told,
 * and what marks their tracking as a problem. Each is also flagged for the
 * shop (`PROBLEMS` in shipments.ts, which adds the account's own troubles),
 * except the passing ones (`PASSING_TROUBLE`).
 */
export const COURIER_TROUBLE: Record<string, string> = {
  "collection-exception": "The courier had a problem collecting it from the shop. The shop is sorting it out.",
  "collection-failed-attempt": "The courier couldn’t collect it from the shop. The shop is sorting it out.",
  "delivery-exception": "The courier couldn’t deliver it on its last try. Call the shop if you need help.",
  "delivery-failed-attempt": "The courier couldn’t deliver it on its last try. Call the shop if you need help.",
  "delivery-rejected": "The delivery was refused. The shop will be in touch.",
  "on-hold": "The courier is holding it. The shop is finding out why.",
  damaged: "The courier reports it damaged. The shop will be in touch.",
  "under-query": "The courier is looking into a query on it. The shop will be in touch.",
  "returned-to-hub": "It went back to the courier’s depot after a missed delivery. Call the shop if you need help.",
  "return-to-hub": "It’s going back to the courier’s depot after a missed delivery. Call the shop if you need help.",
  "returned-to-sender": "The courier couldn’t deliver it and is returning it to the shop. The shop will be in touch.",
  undeliverable: "The courier couldn’t deliver it. The shop will be in touch.",
};

/**
 * Troubles the courier usually gets past on its next try (a missed delivery,
 * a hold, a query). They are never flagged, since a flag would outlive them:
 * the dashboard's Needs doing shows them from the waybill's live status, and
 * they drop off once a later status (delivered, say) replaces them.
 */
export const PASSING_TROUBLE = new Set(["collection-exception", "collection-failed-attempt", "delivery-exception", "delivery-failed-attempt", "on-hold", "under-query", "return-to-hub"]);

/** Where a booked parcel is, in the customer's words: plain, and promising nothing the courier hasn't said. */
export function trackingWords(status: string | undefined): string {
  if (status && COURIER_TROUBLE[status]) return COURIER_TROUBLE[status];
  if (!hasLeftShop(status)) return "Packed and waiting for the courier to collect it from the shop.";
  if (status === "delivered") return "Delivered.";
  if (status === "out-for-delivery") return "Out for delivery with the courier’s driver.";
  return "With the courier, on its way.";
}

/** Whether a waybill stands on the order: booked, being booked, or a booking whose outcome staff must settle. Failed and cancelled ones don't. */
export const holdsWaybill = (s: { state?: ShipmentState } | undefined) => s?.state !== undefined && s.state !== "failed" && s.state !== "cancelled";

/**
 * Whether the next courier booking takes the order: paid, sent by courier,
 * marked ready to send with its parcels saved, and no waybill standing.
 * The dashboard counts these and the booking sends them, by this one rule.
 */
export const readyToBook = (o: Partial<Pick<Order, "status" | "stage" | "packed">> & { shipment?: { state?: ShipmentState }; fulfilment?: { method?: string } }) =>
  o.status === "paid" && o.fulfilment?.method === "courier" && o.stage === "ready" && !!o.packed && !holdsWaybill(o.shipment);

/** The most orders one courier collection books: what the time in `bookCollection` allows. The dialog takes this many and names the rest as waiting for the next booking. */
export const COLLECTION_MAX = 30;

/** The fields that move an order to a stage, with when, for the customer's tracking. Every stage write uses it. */
export const stageUpdate = (stage: OrderStage, now = new Date().toISOString()) => ({ stage, [`stagedAt.${stage}`]: now });

/** Every photo on the order, across its lines. */
export const orderPhotos = (o: Pick<Order, "lines">) => o.lines.reduce((n, l) => n + fileCount(l), 0);

/** The different photos the order places, by Cloudinary ID: one photo in several places counts once. */
export const photoIds = (o: Pick<Order, "lines">) => [...new Set(o.lines.flatMap((l) => l.sets.flatMap((s) => s.files.map((f) => f.publicId))))];

/** How long a booking holds the order before it counts as stuck: the server stopped before TCG's answer was recorded. */
export const LOCK_MS = 2 * 60 * 1000;

/** A booking whose outcome isn't known, or that stopped half-way: staff must look it up before booking again. */
export const needsLookUp = (s: Shipment | undefined, now = Date.now()) =>
  s?.state === "unknown" || (s?.state === "booking" && now - Date.parse(s.at) >= LOCK_MS);

/** What an admin action on an order comes to: done, perhaps with something to say, or why not. */
export type OrderActionResult = { ok: true; notice?: string } | { error: string };

/** How a shipment state reads to staff. */
export const SHIPMENT_STATES: Record<ShipmentState, string> = {
  booking: "Booking with The Courier Guy…",
  booked: "Booked",
  unknown: "Not sure it was booked",
  failed: "Booking failed",
  cancelled: "Cancelled",
};

/** A payment, ready for the browser to take to PayFast. */
export type Checkout = {
  /** PayFast's payment page, for the redirect form. */
  action: string;
  /** The signed form for the redirect: returns to the receipt, or back to details on cancel. */
  fields: [string, string][];
  /** For Onsite: the payment's identifier and PayFast's script, or null when it could not be had. */
  onsite: { uuid: string; engine: string } | null;
};

/** A Courier Guy pickup point's id, as TCG lists it: "CG653", "RVM00523". */
export const LOCKER_ID = /^[A-Z]{1,4}\d{1,7}$/;

/** "EPG-7K2QX9", as the photo step makes it. */
export const REF = /^EPG-[A-Z0-9]{6}$/;

/** The Cloudinary folder an order's photos are uploaded to (`/api/uploads/sign`), and the order a stored photo's ID belongs to. */
export const orderFolder = (ref: string) => `orders/${ref}/`;
export const refOfFile = (publicId: string) => (publicId.startsWith("orders/") ? publicId.split("/")[1] : "");

/** An attempt's ID, the order's ref and its number: "EPG-7K2QX9-3". */
export const ATTEMPT = /^(EPG-[A-Z0-9]{6})-([1-9]\d{0,2})$/;

/** Pay pressed this many times on one order is not a customer paying: past it, they call the shop. */
export const MAX_ATTEMPTS = 200;

/** PayFast refuses a payment under R5.00. Cents. */
export const MIN_PAYMENT = 500;

/** The longest note staff give a refund or a resolved issue. */
export const NOTE_MAX = 300;

/** Where the customer sees their order, from PayFast's return and from their email. */
export const receiptPath = (ref: string, token: string) => `/checkout/done?ref=${ref}&t=${token}`;

/** "2 × Coffee Mug (1 photo)": a line as the receipt, the emails and the admin name it. */
export const lineWhat = (l: Pick<OrderLine, "name" | "variant" | "quantity">) => `${l.quantity} × ${orderWhat(l.name, l.variant)}`;

/** How many photos the shop has for a line. */
export const fileCount = (l: Pick<OrderLine, "sets">) => l.sets.reduce((n, s) => n + s.files.length, 0);

/** Cents refunded so far. */
export const refundedOf = (o: Pick<Order, "refunds">) => (o.refunds ?? []).reduce((n, r) => n + r.amount, 0);

export const DAY_MS = 24 * 60 * 60 * 1000;

/** How long the shop keeps the photos of a paid order that no account holds, counted from payment (six months). */
export const GUEST_PHOTO_DAYS = 183;

/** How long the shop keeps the photos of a paid order on an account, counted from payment (twelve months), unless its customer deletes them sooner. */
export const ACCOUNT_PHOTO_DAYS = 365;

/** When the sweep deletes the photos of a paid order on an account, as an ISO time. */
export const accountPhotosUntil = (o: Pick<Order, "paidAt" | "createdAt">) => new Date(Date.parse(o.paidAt ?? o.createdAt) + ACCOUNT_PHOTO_DAYS * DAY_MS).toISOString();

/** Whether the shop still holds photos for the order: it took some, and none has been deleted. */
export const holdsPhotos = (o: Pick<Order, "lines" | "photosDeletedAt">) => !o.photosDeletedAt && orderPhotos(o) > 0;

/** How long the photo step keeps an unpaid order's photos before starting over. */
export const KEEP_DAYS = 10;

/**
 * How long a customer's word that PayFast's window said paid stops the order
 * being paid again: past the next daily check of PayFast's history, which
 * finds a payment whose notice went missing, and flags the order when none
 * came.
 */
export const REPORTED_HOLD_MS = 2 * DAY_MS;

/** The ID of the order's latest payment attempt: PayFast's `m_payment_id`, as `ATTEMPT` reads it. */
export const latestAttempt = (o: Pick<Order, "ref" | "attempts">) => `${o.ref}-${o.attempts}`;

/** When PayFast's window reported the unpaid order's latest attempt paid; null when it didn't, or a later attempt has been made since. */
export const reportedAt = (o: Pick<Order, "status" | "ref" | "attempts" | "reportedPaid">) =>
  o.status === "pending" && o.reportedPaid?.attempt === latestAttempt(o) ? Date.parse(o.reportedPaid.at) : null;

/** Whether PayFast's window reported the order's latest attempt paid, lately enough to wait for its notice rather than offer Pay again. */
export const awaitingNotice = (o: Pick<Order, "status" | "ref" | "attempts" | "reportedPaid">, now = Date.now()) => {
  const reported = reportedAt(o);
  return reported !== null && now - reported < REPORTED_HOLD_MS;
};

/** When the daily sweep deletes an unpaid order's photos: always after the browser has let go of them. */
export const SWEEP_AFTER_DAYS = KEEP_DAYS + 4;

/** The secret the photo step makes beside the ref: 32 hex characters, kept in that browser only. */
export const ORDER_KEY = /^[0-9a-f]{32}$/;

/** At most this many lines in one order: past it is a bulk enquiry. */
const MAX_LINES = 100;

const str = (x: unknown) => (typeof x === "string" ? x : "");

function readSet(x: unknown): LineSet | null {
  const s = x as { files?: unknown; words?: unknown } | null;
  if (!s || !Array.isArray(s.files)) return null;
  const files = s.files.map((f): PlacedFile | null => {
    const p = f as Partial<PlacedFile> | null;
    if (!p || typeof p.publicId !== "string" || !Number.isInteger(p.version) || !Number.isInteger(p.slot)) return null;
    return { slot: p.slot!, label: str(p.label), publicId: p.publicId, version: p.version!, edited: p.edited === true };
  });
  return files.every(Boolean) ? { files: files as PlacedFile[], words: str(s.words) } : null;
}

function readLine(x: unknown): LineInput | null {
  const l = x as { sku?: unknown; quantity?: unknown; sets?: unknown; frame?: { empty?: unknown; quote?: unknown }; note?: unknown; wrap?: unknown } | null;
  if (!l || typeof l.sku !== "string" || typeof l.quantity !== "number" || !Array.isArray(l.sets)) return null;
  const sets = l.sets.map(readSet);
  if (!sets.every(Boolean)) return null;
  const line: LineInput = { sku: l.sku, quantity: l.quantity, sets: sets as LineSet[], note: str(l.note) };
  if (l.wrap === true) line.wrap = true;
  if (l.frame) line.frame = { empty: l.frame.empty === true, quote: l.frame.quote === true };
  return line;
}

/**
 * Reads what the browser sent into an `OrderInput`, or null when it is not
 * shaped like one. Only the shape: whether it can be sold is `priceOrder`'s.
 */
export function readOrderInput(x: unknown): OrderInput | null {
  const o = x as {
    ref?: unknown;
    key?: unknown;
    contact?: unknown;
    fulfilment?: { method?: unknown; to?: unknown; address?: unknown; locker?: unknown; recipient?: unknown; service?: unknown; insure?: unknown };
    lines?: unknown;
    shownTotal?: unknown;
    code?: unknown;
    accepted?: unknown;
  } | null;
  if (!o || typeof o.ref !== "string" || typeof o.key !== "string" || !ORDER_KEY.test(o.key) || typeof o.shownTotal !== "number" || !Array.isArray(o.lines) || o.lines.length > MAX_LINES) return null;
  const contact = readContact(o.contact);
  const lines = o.lines.map(readLine);
  if (!contact || !lines.every(Boolean)) return null;
  let fulfilment: FulfilmentInput;
  const f = o.fulfilment;
  if (f?.method === "collect") fulfilment = { method: "collect" };
  else if (f?.method === "courier") {
    const recipient = f.recipient == null ? null : readRecipient(f.recipient);
    if (f.recipient != null && !recipient) return null;
    if (f.to === "locker") {
      if (typeof f.locker !== "string" || !LOCKER_ID.test(f.locker)) return null;
      fulfilment = { method: "courier", to: "locker", locker: f.locker, recipient };
    } else {
      const address = readAddress(f.address);
      if (!address || typeof f.service !== "string") return null;
      fulfilment = { method: "courier", address, recipient, service: f.service, insure: f.insure === true };
    }
  } else return null;
  return { ref: o.ref, key: o.key, contact, fulfilment, lines: lines as LineInput[], shownTotal: o.shownTotal, code: typeof o.code === "string" && o.code.length <= 40 ? o.code : null, accepted: typeof o.accepted === "string" ? o.accepted : "" };
}
