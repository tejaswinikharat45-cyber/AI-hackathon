"use client";

import Link from "next/link";
import { Icon } from "@/components/Icons";
import { ScreenHeader } from "@/components/ui";
import { NGO_ORDERS, fmtTime, listingsForVendor } from "@/lib/data";
import { donatedMeals, useStore } from "@/lib/store";

export default function DonateHome() {
  const { donations, ready } = useStore();
  const mine = ready ? donations : [];
  const myMeals = mine.reduce((n, d) => n + d.meals, 0);
  const mySpend = mine.reduce((n, d) => n + d.total, 0);

  return (
    <div className="pb-32">
      <ScreenHeader title="Donate a meal" back={null} />

      {/* How it works */}
      <section className="relative mx-4 overflow-hidden rounded-3xl bg-forest p-5 text-white">
        <p className="font-display text-2xl font-bold leading-tight">Feed someone tonight</p>
        <p className="mt-2 text-sm leading-relaxed text-white/85">
          These NGOs have already ordered and paid for food. Buy extra meals from the same kitchen and it hands them over{" "}
          <strong>for free, on top of the NGO&apos;s order</strong>.
        </p>
        <ol className="mt-4 space-y-2 text-sm">
          {["Pick an NGO order below", "Choose the food you want to donate", "The kitchen gives it to the NGO at pickup"].map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </section>

      {mine.length > 0 && (
        <section className="mx-4 mt-4 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Your donations</h2>
            <span className="text-sm font-semibold text-forest">
              {myMeals} {myMeals === 1 ? "meal" : "meals"} · ₹{mySpend}
            </span>
          </div>
          <ul className="mt-2 divide-y divide-line">
            {mine.slice(0, 4).map((d) => {
              const ngo = NGO_ORDERS.find((n) => n.id === d.ngoOrderId);
              return (
                <li key={d.id}>
                  <Link href={`/donations/${d.id}`} className="flex items-center gap-3 py-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand text-brand">
                      <Icon name="heart" className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold">{ngo?.ngo}</span>
                      <span className="block text-xs text-muted">
                        {d.meals} {d.meals === 1 ? "meal" : "meals"} · {d.id}
                      </span>
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        d.status === "handed" ? "bg-green-100 text-green-800" : "bg-brand/10 text-brand"
                      }`}
                    >
                      {d.status === "handed" ? "Handed over" : d.status === "preparing" ? "Preparing" : "Confirmed"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2 className="mt-7 px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">NGO orders waiting</h2>
      <ul className="mt-3 grid gap-4 px-4 md:grid-cols-2">
        {NGO_ORDERS.map((n) => {
          const donated = donatedMeals(n.id, n.donatedBase, mine);
          const remaining = Math.max(0, n.wantExtra - donated);
          const pct = Math.min(100, Math.round((donated / n.wantExtra) * 100));
          const items = listingsForVendor(n.vendor);
          const full = remaining === 0;
          return (
            <li key={n.id}>
              <Link href={`/donate/${n.id}`} className="block rounded-2xl border border-line bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-forest font-display text-xl font-bold text-white">
                    {n.ngo.charAt(0)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-bold leading-tight">{n.ngo}</p>
                    <p className="text-xs text-muted">
                      {n.area} · {n.mission}
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-sand p-3 text-sm">
                  <p>
                    <span className="font-semibold">Paid order:</span> {n.ordered}
                  </p>
                  <p className="mt-0.5 text-muted">
                    from <strong className="text-ink">{n.vendor}</strong> · pickup {fmtTime(n.pickupStart)} – {fmtTime(n.pickupEnd)}
                  </p>
                </div>

                <div className="mt-3">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold">
                      {donated} of {n.wantExtra} extra meals donated
                    </span>
                    <span className="text-xs text-muted">{full ? "Fully covered" : `${remaining} still needed`}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted">
                    {items.length} {items.length === 1 ? "item" : "items"} to choose from
                  </span>
                  <span className={`rounded-xl px-4 py-2 text-sm font-bold ${full ? "bg-line text-muted" : "bg-brand text-white"}`}>
                    {full ? "Fully covered" : "Donate food"}
                  </span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="mx-4 mt-6 text-xs text-muted">
        Demo data: the NGO orders above are samples. Donated food is taken off sale and handed over by the restaurant when the NGO collects its order.
      </p>
    </div>
  );
}
