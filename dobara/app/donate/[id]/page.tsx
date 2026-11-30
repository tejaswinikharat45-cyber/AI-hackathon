"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import FoodArt from "@/components/FoodArt";
import { DietDot } from "@/components/ListingCard";
import { ScreenHeader } from "@/components/ui";
import { NGO_ORDERS, discountPct, fmtTime, listingsForVendor } from "@/lib/data";
import { donatedMeals, useStore } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DonateFlow />
    </Suspense>
  );
}

function DonateFlow() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { available, donations, donate, ready, remote, user } = useStore();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const ngo = NGO_ORDERS.find((n) => n.id === id);
  if (!ngo) {
    return (
      <div className="px-4 pt-20 text-center">
        <p className="text-muted">We couldn&apos;t find that NGO order.</p>
        <Link href="/donate" className="mt-4 inline-block font-semibold text-brand">
          Back to donations
        </Link>
      </div>
    );
  }

  const items = listingsForVendor(ngo.vendor);
  const donated = donatedMeals(ngo.id, ngo.donatedBase, ready ? donations : []);
  const remaining = Math.max(0, ngo.wantExtra - donated);
  const pct = Math.min(100, Math.round((donated / ngo.wantExtra) * 100));
  const meals = Object.values(qty).reduce((n, q) => n + q, 0);
  const total = items.reduce((n, l) => n + (qty[l.id] ?? 0) * l.price, 0);
  const room = remaining - meals; // meals still allowed to add

  const change = (listingId: string, delta: number, max: number) =>
    setQty((s) => ({ ...s, [listingId]: Math.max(0, Math.min(max, (s[listingId] ?? 0) + delta)) }));

  const submit = async () => {
    if (remote && !user) {
      router.push(`/login?next=/donate/${ngo.id}`);
      return;
    }
    const res = await donate(
      ngo.id,
      items.map((l) => ({ listingId: l.id, qty: qty[l.id] ?? 0 })),
      note,
    );
    if (typeof res === "string") {
      setError(res);
      return;
    }
    router.replace(`/donations/${res.id}`);
  };

  return (
    <div className="pb-44 lg:mx-auto lg:max-w-2xl">
      <ScreenHeader title="Donate a meal" back="/donate" />

      <section className="mx-4 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-forest font-display text-xl font-bold text-white">
            {ngo.ngo.charAt(0)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold leading-tight">{ngo.ngo}</p>
            <p className="text-xs text-muted">
              {ngo.area} · {ngo.mission}
            </p>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-sand p-3 text-sm">
          <p>
            <span className="font-semibold">Already ordered and paid by the NGO:</span> {ngo.ordered}
          </p>
          <p className="mt-0.5 text-muted">
            at <strong className="text-ink">{ngo.vendor}</strong> · pickup {fmtTime(ngo.pickupStart)} – {fmtTime(ngo.pickupEnd)}
          </p>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">
              {donated} of {ngo.wantExtra} extra meals donated
            </span>
            <span className="text-xs text-muted">{remaining} still needed</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </section>

      {remaining === 0 ? (
        <div className="mx-4 mt-5 rounded-2xl border border-line bg-white p-8 text-center">
          <p className="font-bold">This NGO&apos;s extra meals are fully covered. Thank you!</p>
          <Link href="/donate" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white">
            See other NGOs
          </Link>
        </div>
      ) : (
        <>
          <h2 className="mt-6 px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">Choose food to donate</h2>
          <ul className="mt-3 space-y-3 px-4">
            {items.map((l) => {
              const left = available(l);
              const q = qty[l.id] ?? 0;
              const max = Math.min(left, q + room);
              return (
                <li key={l.id} className={`flex items-center gap-3 rounded-2xl border bg-white p-3 ${q > 0 ? "border-brand" : "border-line"}`}>
                  <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-sand">
                    <FoodArt kind={l.art} className={`h-full w-full p-1 ${left === 0 ? "opacity-40 grayscale" : ""}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[15px] font-bold">{l.name}</p>
                      <DietDot veg={l.veg} />
                    </div>
                    <p className="text-sm">
                      <span className="font-display text-base font-bold text-brand">₹{l.price}</span>{" "}
                      <span className="text-xs text-muted line-through">₹{l.originalPrice}</span>{" "}
                      <span className="text-xs font-bold text-forest">{discountPct(l)}% off</span>
                    </p>
                    <p className="text-xs text-muted">{left === 0 ? "Sold out" : `${left} left`}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      aria-label={`Fewer ${l.name}`}
                      onClick={() => change(l.id, -1, max)}
                      disabled={q === 0}
                      className="grid h-8 w-8 place-items-center rounded-full border border-line font-bold disabled:opacity-35"
                    >
                      −
                    </button>
                    <span className="w-4 text-center text-sm font-bold">{q}</span>
                    <button
                      aria-label={`More ${l.name}`}
                      onClick={() => change(l.id, 1, max)}
                      disabled={q >= max}
                      className="grid h-8 w-8 place-items-center rounded-full bg-brand font-bold text-white disabled:opacity-35"
                    >
                      +
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          <section className="mx-4 mt-5">
            <label className="block text-sm font-semibold">
              Message for the NGO <span className="font-normal text-muted">(optional)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={160}
                placeholder="e.g. Enjoy your meal!"
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-brand"
              />
            </label>
          </section>

          <section className="mx-4 mt-5 rounded-2xl border border-line bg-white p-4">
            <h2 className="font-display text-base font-bold">Payment</h2>
            <label className="mt-2 flex items-center gap-3 rounded-xl border border-brand bg-brand/5 px-3 py-3">
              <input type="radio" checked readOnly className="h-4 w-4 accent-[#f26b1d]" />
              <span className="flex-1 text-[15px] font-semibold">UPI (demo)</span>
            </label>
            <p className="mt-2 text-xs text-muted">
              This is a demo: no real money is charged yet. Online payments are coming soon.
            </p>
          </section>
        </>
      )}

      {remaining > 0 && (
        <div className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 border-t sm:max-w-[720px] lg:left-[calc(50%+7.5rem)] lg:max-w-2xl lg:rounded-t-2xl border-line bg-white px-4 pb-5 pt-3 shadow-[0_-8px_24px_rgba(60,30,0,.08)]">
          {error && (
            <p role="alert" className="mb-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          )}
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="text-muted">
              {meals} {meals === 1 ? "meal" : "meals"} for {ngo.ngo}
            </span>
            <span className="font-display text-lg font-bold">₹{total}</span>
          </div>
          <button
            onClick={submit}
            disabled={meals === 0}
            className="w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-muted/40"
          >
            {meals === 0 ? "Choose food to donate" : `Donate ₹${total}`}
          </button>
        </div>
      )}
    </div>
  );
}
