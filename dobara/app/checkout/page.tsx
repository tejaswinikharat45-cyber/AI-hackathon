"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { EmptyState, ScreenHeader } from "@/components/ui";
import { DELIVERY_FEE, LISTINGS, pickupLabel } from "@/lib/data";
import { useDist, useStore, type OrderMode } from "@/lib/store";

export default function Checkout() {
  const router = useRouter();
  const { cart, placeOrder, ready, location, remote, user } = useStore();
  const [busy, setBusy] = useState(false);
  const dist = useDist();
  const [mode, setMode] = useState<OrderMode>("delivery"); // delivery first, like the cart total
  const [error, setError] = useState("");

  const lines = LISTINGS.filter((l) => (cart[l.id] ?? 0) > 0).map((l) => ({ l, qty: cart[l.id] }));
  const itemsTotal = lines.reduce((n, x) => n + x.l.price * x.qty, 0);
  const fee = mode === "delivery" ? DELIVERY_FEE : 0;
  const total = itemsTotal + fee;
  const hasAddress = !!location.area; // delivery needs a chosen location
  const payLabel = mode === "delivery" ? "Cash on Delivery" : "Cash on Pickup";

  if (ready && lines.length === 0) {
    return (
      <div>
        <ScreenHeader title="Checkout" back="/cart" />
        <EmptyState text="Nothing to check out yet." cta="Browse food" href="/browse" />
      </div>
    );
  }

  const onPlace = async () => {
    if (mode === "delivery" && !hasAddress) {
      setError("Please choose your delivery location first.");
      return;
    }
    if (remote && !user) {
      router.push("/login?next=/checkout");
      return;
    }
    setBusy(true);
    const order = await placeOrder(
      payLabel,
      mode === "delivery"
        ? { mode, deliverTo: { address: `${location.label}, ${location.address}`, area: location.area } }
        : { mode },
    );
    setBusy(false);
    if (typeof order === "string") {
      setError(order);
      return;
    }
    router.replace(`/orders/${order.id}`);
  };

  return (
    <div className="flex min-h-screen flex-col pb-6 lg:mx-auto lg:min-h-0 lg:max-w-xl">
      <ScreenHeader title="Checkout" back="/cart" />

      {/* Pickup or delivery */}
      <section className="px-4">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-line p-1" role="radiogroup" aria-label="How do you want your order?">
          {(
            [
              ["pickup", "Pickup", "Collect it yourself"],
              ["delivery", "Delivery", `+ ₹${DELIVERY_FEE} delivery fee`],
            ] as [OrderMode, string, string][]
          ).map(([k, label, sub]) => (
            <button
              key={k}
              role="radio"
              aria-checked={mode === k}
              onClick={() => {
                setMode(k);
                setError("");
              }}
              className={`rounded-xl px-3 py-2.5 text-center transition-colors ${mode === k ? "bg-white shadow-sm" : ""}`}
            >
              <span className={`block text-[15px] font-bold ${mode === k ? "text-brand" : "text-ink/70"}`}>{label}</span>
              <span className="block text-[11px] text-muted">{sub}</span>
            </button>
          ))}
        </div>
      </section>

      {mode === "pickup" ? (
        <>
          <section className="mt-5 px-4">
            <h2 className="font-display text-base font-bold">Pickup Location</h2>
            <ul className="mt-2 space-y-2">
              {lines.map(({ l }) => (
                <li key={l.id} className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
                  <Icon name="pin" className="h-5 w-5 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">{l.vendor}</p>
                    <p className="text-xs text-muted">
                      {dist(l)} km · {l.area}, Bengaluru
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-5 px-4">
            <h2 className="font-display text-base font-bold">Pickup Time</h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {lines.map(({ l }) => (
                <div key={l.id} className="rounded-xl border border-brand bg-brand/10 px-3 py-2 text-center">
                  <p className="text-sm font-bold text-brand">Today</p>
                  <p className="text-xs font-semibold text-brand/90">{pickupLabel(l)}</p>
                  <p className="truncate text-[10px] text-muted">{l.vendor}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Collect each item within that kitchen&apos;s pickup window.</p>
          </section>
        </>
      ) : (
        <section className="mt-5 px-4">
          <h2 className="font-display text-base font-bold">Delivery Address</h2>
          <Link href="/location" className="mt-2 flex items-center gap-3 rounded-xl border border-line bg-white p-3">
            <Icon name="pin" className="h-5 w-5 shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{hasAddress ? location.label : "Choose your location"}</p>
              <p className="truncate text-xs text-muted">{hasAddress ? location.address : "We need to know where to deliver"}</p>
            </div>
            <span className="text-sm font-bold text-brand">{hasAddress ? "Change" : "Choose"}</span>
          </Link>
          <p className="mt-2 text-xs text-muted">
            A delivery partner collects your order from {lines.length > 1 ? "the kitchens" : lines[0]?.l.vendor} once it&apos;s ready. Expect about 35 minutes.
          </p>
        </section>
      )}

      <section className="mt-5 px-4">
        <h2 className="font-display text-base font-bold">Payment Method</h2>
        <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white">
          {[
            { id: "upi", label: "UPI", soon: true },
            { id: "card", label: "Card", soon: true },
            { id: "cash", label: payLabel, soon: false },
          ].map((p) => (
            <li key={p.id}>
              <label className={`flex items-center gap-3 px-4 py-3.5 ${p.soon ? "opacity-50" : "cursor-pointer"}`}>
                <input type="radio" name="payment" checked={!p.soon} disabled={p.soon} readOnly className="h-4 w-4 accent-[#f26b1d]" />
                <span className="flex-1 text-[15px] font-semibold">{p.label}</span>
                {p.soon && <span className="rounded-md bg-sand px-2 py-0.5 text-[10px] font-bold text-muted">Coming soon</span>}
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Online payments are coming soon. For now you pay {mode === "delivery" ? "the delivery partner when it arrives" : "the kitchen when you collect"}.
        </p>
      </section>

      {/* Bill */}
      <dl className="mx-4 mt-5 space-y-1.5 rounded-xl border border-line bg-white p-4 text-[15px]">
        <div className="flex justify-between">
          <dt className="text-muted">Items</dt>
          <dd>₹{itemsTotal}</dd>
        </div>
        {mode === "delivery" && (
          <div className="flex justify-between">
            <dt className="text-muted">Delivery fee</dt>
            <dd>₹{fee}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-line pt-2 text-lg font-bold">
          <dt>Total</dt>
          <dd className="font-display">₹{total}</dd>
        </div>
      </dl>

      <div className="mt-auto px-4 pt-6">
        {error && (
          <p role="alert" className="mb-2 text-sm font-semibold text-red-700">
            {error}
          </p>
        )}
        <button
          onClick={onPlace}
          disabled={busy}
          className="w-full rounded-xl bg-brand py-4 text-base font-bold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {busy ? "Placing your order…" : remote && !user ? "Log in to place order" : `Place ${mode === "delivery" ? "Delivery " : ""}Order · ₹${total}`}
        </button>
      </div>
    </div>
  );
}
