"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import Sheet from "@/components/Sheet";
import { AREA_NAMES, nearestArea } from "@/lib/geo";
import { useStore, type Address } from "@/lib/store";

const LABEL_ICON: Record<Address["label"], string> = { Home: "home", Work: "briefcase", Other: "pin" };

export default function LocationPage() {
  const router = useRouter();
  const { location, setLocation, addresses, addAddress, removeAddress } = useStore();
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [locating, setLocating] = useState(false);
  const [adding, setAdding] = useState(false);

  // add-address form
  const [label, setLabel] = useState<Address["label"]>("Home");
  const [house, setHouse] = useState("");
  const [street, setStreet] = useState("");
  const [area, setArea] = useState(AREA_NAMES[0]);
  const [formError, setFormError] = useState("");

  const results = AREA_NAMES.filter((a) => a.toLowerCase().includes(q.trim().toLowerCase()));

  const choose = (p: { label: string; address: string; area: string }) => {
    setLocation(p);
    router.replace("/home");
  };

  const useCurrent = () => {
    setMsg("");
    if (!("geolocation" in navigator)) {
      setMsg("Your browser can't share its location. Search for an area below instead.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { area: near, km } = nearestArea(pos.coords.latitude, pos.coords.longitude);
        if (km > 35) {
          setMsg("You seem to be outside Bengaluru. Dobara only works in Bengaluru for now, so pick an area below.");
          return;
        }
        choose({ label: "Current location", address: `Near ${near}, Bengaluru`, area: near });
      },
      (err) => {
        setLocating(false);
        setMsg(
          err.code === err.PERMISSION_DENIED
            ? "Location permission is off. Allow it in your browser settings, or search for an area below."
            : "We couldn't find your location. Search for an area below instead.",
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!house.trim()) {
      setFormError("Please enter your house, flat or building.");
      return;
    }
    setFormError("");
    addAddress({ label, line: [house.trim(), street.trim()].filter(Boolean).join(", "), area });
    setAdding(false);
    setHouse("");
    setStreet("");
    router.replace("/home");
  };

  return (
    <div className="pb-10 lg:mx-auto lg:max-w-2xl">
      <header className="flex items-center gap-3 px-4 pb-3 pt-5">
        <Link href="/home" aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white">
          <Icon name="chevron" className="h-5 w-5" />
        </Link>
        <h1 className="font-display text-xl font-bold">Select a location</h1>
      </header>

      <label className="mx-4 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3.5">
        <Icon name="search" className="h-5 w-5 shrink-0" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for area, street name..."
          aria-label="Search for an area"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="text-muted">
            <Icon name="close" className="h-4 w-4" />
          </button>
        )}
      </label>

      {q.trim() ? (
        <ul className="mx-4 mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {results.length === 0 && <li className="p-6 text-center text-sm text-muted">No area matches &ldquo;{q}&rdquo; in Bengaluru.</li>}
          {results.map((a) => (
            <li key={a}>
              <button
                onClick={() => choose({ label: a, address: `${a}, Bengaluru`, area: a })}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
              >
                <Icon name="pin" className="h-5 w-5 shrink-0 text-brand" />
                <span className="flex-1">
                  <span className="block font-semibold">{a}</span>
                  <span className="text-xs text-muted">Bengaluru</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="mx-4 mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            <button onClick={useCurrent} disabled={locating} className="flex w-full items-center gap-3 px-4 py-4 text-left">
              <Icon name="target" className="h-6 w-6 shrink-0 text-brand" />
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold text-brand">{locating ? "Finding you…" : "Use current location"}</span>
                <span className="block truncate text-sm text-ink/75">{location.address}</span>
              </span>
              <Icon name="arrow" className="h-4 w-4 text-muted" />
            </button>
            <button onClick={() => setAdding(true)} className="flex w-full items-center gap-3 px-4 py-4 text-left">
              <Icon name="plus" className="h-6 w-6 shrink-0 text-brand" />
              <span className="flex-1 text-[17px] font-bold text-brand">Add Address</span>
              <Icon name="arrow" className="h-4 w-4 text-muted" />
            </button>
          </div>
          {msg && (
            <p role="alert" className="mx-4 mt-3 rounded-xl bg-amber-100/80 p-3 text-sm">
              {msg}
            </p>
          )}

          <h2 className="mt-7 px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">Saved addresses</h2>
          {addresses.length === 0 ? (
            <p className="mx-4 mt-3 rounded-2xl border border-dashed border-line bg-white/60 p-5 text-center text-sm text-muted">
              No saved addresses yet. Tap &ldquo;Add Address&rdquo; to save your home or work.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 px-4">
              {addresses.map((a) => (
                <li key={a.id} className="rounded-2xl border border-line bg-white p-4">
                  <div className="flex gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand text-brand">
                      <Icon name={LABEL_ICON[a.label]} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-bold">{a.label}</p>
                      <p className="mt-0.5 text-sm text-ink/75">
                        {a.line}, {a.area}, Bengaluru
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => choose({ label: a.label, address: `${a.line}, ${a.area}`, area: a.area })}
                      className="flex-1 rounded-xl border border-brand py-2 text-sm font-bold text-brand"
                    >
                      Use this address
                    </button>
                    <button
                      onClick={() => removeAddress(a.id)}
                      aria-label={`Delete ${a.label} address`}
                      className="grid h-10 w-10 place-items-center rounded-xl border border-line text-muted hover:text-red-700"
                    >
                      <Icon name="trash" className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-7 px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">Popular areas</h2>
          <div className="mt-3 flex flex-wrap gap-2 px-4">
            {AREA_NAMES.map((a) => (
              <button
                key={a}
                onClick={() => choose({ label: a, address: `${a}, Bengaluru`, area: a })}
                className={`rounded-full border px-4 py-2 text-sm font-semibold ${
                  location.area === a ? "border-brand bg-brand/10 text-brand" : "border-line bg-white"
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add address">
        <form onSubmit={save} className="mt-4 space-y-4">
          <div className="flex gap-2" role="radiogroup" aria-label="Address type">
            {(["Home", "Work", "Other"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={label === l}
                onClick={() => setLabel(l)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-sm font-bold ${
                  label === l ? "border-brand bg-brand/10 text-brand" : "border-line"
                }`}
              >
                <Icon name={LABEL_ICON[l]} className="h-4 w-4" />
                {l}
              </button>
            ))}
          </div>
          <label className="block text-sm font-semibold">
            House / flat / building
            <input
              value={house}
              onChange={(e) => setHouse(e.target.value)}
              placeholder="e.g. Flat 402, Sunrise Apartments"
              className="mt-1.5 w-full rounded-xl border border-line px-3 py-3 text-[15px] font-normal outline-none focus:border-brand"
            />
          </label>
          <label className="block text-sm font-semibold">
            Street / landmark <span className="font-normal text-muted">(optional)</span>
            <input
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="e.g. 12th Main, near the park"
              className="mt-1.5 w-full rounded-xl border border-line px-3 py-3 text-[15px] font-normal outline-none focus:border-brand"
            />
          </label>
          <label className="block text-sm font-semibold">
            Area
            <select
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-3 text-[15px] font-normal"
            >
              {AREA_NAMES.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          {formError && <p className="text-sm font-semibold text-red-700">{formError}</p>}
          <button type="submit" className="w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white">
            Save and use this address
          </button>
        </form>
      </Sheet>
    </div>
  );
}
