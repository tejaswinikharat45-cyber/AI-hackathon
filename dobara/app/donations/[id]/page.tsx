"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import BagArt from "@/components/BagArt";
import { NGO_ORDERS, fmtTime } from "@/lib/data";
import { fmtClock, getListing, useStore, type DonationStatus } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Thanks />
    </Suspense>
  );
}

const STEPS: { key: DonationStatus; label: string; hint: string }[] = [
  { key: "confirmed", label: "Donation confirmed", hint: "The restaurant has been told" },
  { key: "preparing", label: "Restaurant preparing", hint: "Extra meals packed with the NGO's order" },
  { key: "handed", label: "Handed to the NGO", hint: "Free of charge, on top of their order" },
];

function Thanks() {
  const { id } = useParams<{ id: string }>();
  const { donations, setDonationStatus, ready } = useStore();
  const d = donations.find((x) => x.id === id);

  if (!ready) return null;
  if (!d) {
    return (
      <div className="px-4 pt-20 text-center">
        <p className="text-muted">Donation not found.</p>
        <Link href="/donate" className="mt-4 inline-block font-semibold text-brand">
          Back to donations
        </Link>
      </div>
    );
  }

  const ngo = NGO_ORDERS.find((n) => n.id === d.ngoOrderId);
  const current = STEPS.findIndex((s) => s.key === d.status);
  const nextStep = STEPS[current + 1];

  return (
    <div className="px-5 pb-12 pt-14 text-center lg:mx-auto lg:max-w-xl">
      <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-[#3d8f4f] shadow-lg shadow-[#3d8f4f]/30">
        <svg viewBox="0 0 24 24" className="h-10 w-10 text-white" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 12.500 4.500 4.500L19 7.500" />
        </svg>
      </div>
      <h1 className="font-display mt-5 text-3xl font-bold">Thank you!</h1>
      <p className="mt-2 text-[15px] leading-relaxed">
        <strong>
          {d.meals} {d.meals === 1 ? "meal" : "meals"}
        </strong>{" "}
        will reach <strong>{ngo?.ngo}</strong> for free, on top of what they already ordered.
      </p>
      <BagArt smile className="mx-auto mt-2 h-40 w-40" />

      <div className="rounded-2xl border border-line bg-white p-4 text-left">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">Donation ID</span>
          <span className="font-mono text-sm font-semibold">{d.id}</span>
        </div>
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
          {d.items.map((i) => (
            <li key={i.listingId} className="flex justify-between">
              <span>
                {i.qty} × {getListing(i.listingId)?.name}
              </span>
              <span className="text-muted">₹{i.qty * i.price}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold">
          <span>Total donated</span>
          <span className="font-display">₹{d.total}</span>
        </div>
        {ngo && (
          <p className="mt-3 rounded-xl bg-sand p-3 text-sm text-ink/80">
            <strong>{ngo.vendor}</strong> hands these over when {ngo.ngo} collects their order, {fmtTime(ngo.pickupStart)} –{" "}
            {fmtTime(ngo.pickupEnd)}.
          </p>
        )}
        {d.note && <p className="mt-3 text-sm italic text-muted">&ldquo;{d.note}&rdquo;</p>}
        <p className="mt-3 text-xs text-muted">Demo payment: no real money was charged.</p>
      </div>

      <ol className="mt-4 rounded-2xl border border-line bg-white p-5 text-left">
        {STEPS.map((s, i) => {
          const done = i <= current;
          return (
            <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0">
              {i < STEPS.length - 1 && <span className={`absolute left-[11px] top-6 h-full w-0.5 ${i < current ? "bg-brand" : "bg-line"}`} />}
              <span
                className={`z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${
                  done ? "bg-brand" : "border-2 border-line bg-white"
                }`}
              >
                {done ? "✓" : ""}
              </span>
              <div>
                <p className={`text-[15px] font-bold ${done ? "" : "text-muted"}`}>{s.label}</p>
                <p className="text-xs text-muted">{done && d.times[s.key] ? `${fmtClock(d.times[s.key])} · ${s.hint}` : s.hint}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {nextStep && (
        <button
          onClick={() => setDonationStatus(d.id, nextStep.key)}
          className="mt-3 w-full rounded-xl border border-dashed border-brand/50 py-3 text-xs font-bold text-brand hover:bg-brand/5"
        >
          Demo: simulate restaurant → {nextStep.label}
        </button>
      )}

      <div className="mt-6 space-y-3">
        <Link href="/donate" className="block rounded-xl bg-brand py-4 text-base font-bold text-white">
          Donate more
        </Link>
        <Link href="/home" className="block text-sm font-semibold text-muted">
          Back to home
        </Link>
      </div>
    </div>
  );
}
