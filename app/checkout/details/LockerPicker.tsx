"use client";

import { useEffect, useRef, useState } from "react";

import type { CartLine } from "@/lib/catalog/cart";
import { plural } from "@/lib/catalog/listing";
import { lockerWhere, type LockerChoice } from "@/lib/checkout/order";
import { Alert, Pin, Search } from "@/app/site/icons";
import { Field, inputProps } from "../Field";
import { findLockersAction } from "./actions";

type Found = { status: "idle" } | { status: "busy" } | { status: "done"; list: LockerChoice[]; near: boolean } | { status: "error"; text: string };

type Line = Pick<CartLine, "sku" | "quantity">;

const UNREACHABLE = "We couldn’t reach The Courier Guy just now. Try again in a moment.";
const TOO_MANY = "That’s a lot of searches in a short while. Wait a few minutes, then search again.";
const SHORT = "Type at least two letters of a suburb, town or shopping centre.";

/** "1.2 km away". */
const away = (km: number) => `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;

/**
 * Choosing the Courier Guy locker an order goes to: by the customer's
 * location (asked only when they press for it, and sent nowhere but to
 * TCG's search, through the shop's server) or by a suburb, town or locker
 * name. Lists TCG's lockers only, never Pudo points or counters, and only
 * those with a compartment the cart's parcels fit. Once one is chosen it
 * shows as a card, with its address, hours and directions.
 *
 * Each locker found is a button, not a radio: a radio is chosen by the arrow
 * keys on the way past, and choosing closes the list. Focus goes to the card
 * once one is chosen, and back to the search when the customer asks for
 * another; one status line, always present, says what the search came to.
 */
export function LockerPicker({ chosen, onChoose, lines, onDoor }: { chosen: LockerChoice | null; onChoose: (l: LockerChoice) => void; lines: Line[]; onDoor: () => void }) {
  const [search, setSearch] = useState("");
  const [short, setShort] = useState(false);
  const [found, setFound] = useState<Found>({ status: "idle" });
  const [picking, setPicking] = useState(!chosen);
  // Set when the customer switches between the list and the card, so focus follows them there; never on the first render.
  const refocus = useRef(false);
  const cardRef = useRef<HTMLParagraphElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    (picking ? searchRef : cardRef).current?.focus();
  }, [picking]);

  const show = (yes: boolean) => {
    refocus.current = true;
    setPicking(yes);
  };

  const busy = found.status === "busy";
  const find = async (q: { lat: number; lng: number } | { search: string }) => {
    setFound({ status: "busy" });
    const list = await findLockersAction(q, lines).catch(() => null);
    setFound(Array.isArray(list) ? { status: "done", list, near: "lat" in q } : { status: "error", text: list === "too-many" ? TOO_MANY : UNREACHABLE });
  };

  const nearMe = () => {
    if (busy) return;
    if (!("geolocation" in navigator)) return setFound({ status: "error", text: "This browser can’t share its location. Search by suburb or town instead." });
    setFound({ status: "busy" });
    navigator.geolocation.getCurrentPosition(
      (p) => find({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) =>
        setFound({
          status: "error",
          text:
            e.code === e.PERMISSION_DENIED
              ? "Your location wasn’t shared. Search by suburb or town instead."
              : "We couldn’t find where you are just now. Try again, or search by suburb or town.",
        }),
      { timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  };

  const bySearch = () => {
    if (busy) return;
    if (search.trim().length < 2) {
      setShort(true);
      searchRef.current?.focus();
      return;
    }
    find({ search: search.trim() });
  };

  // Why there's nothing to choose from, when there isn't.
  const problem =
    found.status === "error"
      ? found.text
      : found.status === "done" && !found.list.length
        ? found.near
          ? "There’s no Courier Guy locker for this order within about 20 km of you. Search a nearby town, or have it delivered to the door."
          : "No Courier Guy locker for this order matches that. Try a suburb or town nearby."
        : null;
  // What the search came to, read aloud from the one status line as it changes: the visible lines below carry no role of their own.
  const said = busy ? "Finding lockers…" : (problem ?? (found.status === "done" ? `${plural(found.list.length, "locker", "lockers")} found${found.near ? " near you" : ""}.` : ""));

  return (
    <div className="lockers">
      <p className="visually-hidden" role="status">
        {said}
      </p>

      {chosen && !picking ? (
        <div className="locker">
          <p className="locker__name" ref={cardRef} tabIndex={-1}>
            <Pin size={20} />
            {chosen.name}
          </p>
          <p className="locker__where">{lockerWhere(chosen)}</p>
          {chosen.directions ? <p className="locker__soft">{chosen.directions}</p> : null}
          {chosen.hours ? <p className="locker__soft">Open {chosen.hours}</p> : null}
          <p>
            <button type="button" className="inline-link" onClick={() => show(true)}>
              Choose another locker
            </button>
          </p>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn--blue lockers__near" onClick={nearMe} aria-disabled={busy || undefined}>
            <Pin size={18} /> Use my location
          </button>

          {/* Not a nested form: the page is one form, so Enter here searches rather than paying. */}
          <div
            className="lockers__find"
            role="search"
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.target === searchRef.current) {
                e.preventDefault();
                bySearch();
              }
            }}
          >
            <Field id="locker-search" label="Or search" hint="suburb, town or shopping centre" error={short ? SHORT : undefined}>
              <input
                {...inputProps("locker-search", short ? SHORT : undefined)}
                ref={searchRef}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={60}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setShort(false);
                }}
              />
            </Field>
            <div className="lockers__acts">
              <button type="button" className="pillbtn" onClick={bySearch} aria-disabled={busy || undefined}>
                <Search size={18} /> Search
              </button>
              {chosen ? (
                <button type="button" className="inline-link" onClick={() => show(false)}>
                  Keep {chosen.name}
                </button>
              ) : null}
            </div>
          </div>

          {busy ? (
            <p className="services__wait">
              <span className="services__spin" aria-hidden="true" />
              Finding lockers…
            </p>
          ) : problem ? (
            <div className="services__none">
              <p>
                <Alert size={19} />
                {problem}
              </p>
              <p className="services__acts">
                <button type="button" className="inline-link" onClick={onDoor}>
                  Deliver to the door instead
                </button>
              </p>
            </div>
          ) : found.status === "done" ? (
            <div className="lockers__results">
              <p className="pills__legend" id="lockers-found">
                {found.near ? "Lockers nearest you" : "Lockers found"}
              </p>
              <ul className="lockers__list" aria-labelledby="lockers-found">
                {found.list.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      className="service lockers__item"
                      data-on={chosen?.id === l.id || undefined}
                      aria-current={chosen?.id === l.id || undefined}
                      onClick={() => {
                        onChoose(l);
                        show(false);
                      }}
                    >
                      <span className="service__name">
                        {l.name}
                        <span>{lockerWhere(l)}</span>
                        {l.hours ? <span>Open {l.hours}</span> : null}
                      </span>
                      {l.distance !== null ? <span className="service__price">{away(l.distance)}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
