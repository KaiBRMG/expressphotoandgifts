"use client";

import { useState } from "react";
import { Button, Radio } from "@mantine/core";
import { parcelText, type Boxes, type Parcel } from "@/lib/checkout/boxes";
import type { Handover } from "@/lib/checkout/order";
import { packOrderAction } from "@/app/admin/actions";
import { ParcelFields, parcelsValid } from "./CourierActions";
import { useOrderAction } from "./OrderActions";

/** How each way of handing over reads to staff. */
const HANDOVER: Record<Handover, string> = { dropoff: "We drop it at a Courier Guy locker", collect: "The courier collects it from the shop" };

/**
 * The step that makes a courier order ready to send: the boxes it was packed
 * into, what each weighs, and how it goes to The Courier Guy: dropped by the
 * shop at any of its lockers (the default, on TCG's cheaper locker rates) or
 * collected by its driver. Saving marks the order ready; nothing is booked
 * and the customer isn't told, because the day's orders are booked together
 * from the Dashboard. Once saved, both stay open to change until a waybill
 * is booked.
 *
 * `canDrop`: false when the customer paid for a faster or insured service,
 * which a locker can't give. `pricedForDrop`: the customer's delivery was
 * priced on a drop-off, so a collection costs the shop the difference.
 */
export function PackForm({
  ref_,
  parcels: first,
  handover: firstHandover,
  canDrop,
  pricedForDrop,
  boxes,
  saved,
}: {
  ref_: string;
  parcels: Parcel[];
  handover: Handover;
  canDrop: boolean;
  pricedForDrop: boolean;
  boxes: Boxes;
  saved: boolean;
}) {
  const { pending, error, run } = useOrderAction();
  const [parcels, setParcels] = useState<Parcel[]>(first);
  const [handover, setHandover] = useState<Handover>(firstHandover);
  const [editing, setEditing] = useState(!saved);

  if (!editing) {
    return (
      <div className="oform">
        <p className="osec__lines">
          {parcels.map((p) => parcelText(boxes, p)).join("; ")}. {HANDOVER[handover]}.
        </p>
        <div className="row">
          <Button variant="default" onClick={() => setEditing(true)}>
            Change the parcels or how it goes
          </Button>
        </div>
      </div>
    );
  }

  const ok = parcelsValid(parcels);
  return (
    <form
      className="oform waybill"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) run(() => packOrderAction(ref_, parcels, handover), () => setEditing(false));
      }}
    >
      <ParcelFields parcels={parcels} onChange={setParcels} boxes={boxes} disabled={pending} />
      <Radio.Group value={handover} onChange={(v) => setHandover(v as Handover)} label={<span className="osec__sub">How it goes to The Courier Guy</span>}>
        <div className="waybill__services">
          <Radio size="md" value="dropoff" label={HANDOVER.dropoff} disabled={pending || !canDrop} />
          <Radio size="md" value="collect" label={HANDOVER.collect} disabled={pending} />
        </div>
      </Radio.Group>
      {!canDrop ? (
        <p className="hint">The customer paid for a faster or insured service, which TCG&rsquo;s lockers don&rsquo;t offer, so the courier collects it.</p>
      ) : handover === "collect" && pricedForDrop ? (
        <p className="hint hint--warn" role="status">
          The customer&rsquo;s delivery was priced on a locker drop-off. A collection costs more, and the shop pays the difference; the booking shows what TCG charged.
        </p>
      ) : null}
      <p className="hint">
        Saving marks the order ready to send. It is booked from the Dashboard, {handover === "dropoff" ? "with the other drop-offs" : "with the courier’s collection"}.
      </p>
      {error ? (
        <p className="admin-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row">
        <Button type="submit" loading={pending} disabled={!ok}>
          Save
        </Button>
        {saved ? (
          <Button variant="subtle" onClick={() => (setParcels(first), setHandover(firstHandover), setEditing(false))} disabled={pending}>
            Keep as it was
          </Button>
        ) : null}
      </div>
    </form>
  );
}
