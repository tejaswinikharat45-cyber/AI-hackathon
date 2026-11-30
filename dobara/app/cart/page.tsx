"use client";

import Link from "next/link";
import FoodArt from "@/components/FoodArt";
import { Icon } from "@/components/Icons";
import { EmptyState, ScreenHeader } from "@/components/ui";
import { DELIVERY_FEE, LISTINGS, slugify } from "@/lib/data";
import { useStore } from "@/lib/store";

export default function Cart() {
  const { cart, setCartQty, clearCart, available, ready } = useStore();
  const lines = LISTINGS.filter((l) => (cart[l.id] ?? 0) > 0).map((l) => ({ l, qty: cart[l.id] }));
  const itemTotal = lines.reduce((n, x) => n + x.l.price * x.qty, 0);
  const savings = lines.reduce((n, x) => n + (x.l.originalPrice - x.l.price) * x.qty, 0);
  const total = itemTotal + DELIVERY_FEE;
  const addMoreHref = lines[0] ? `/restaurant/${slugify(lines[0].l.vendor)}` : "/home";

  return (
    <div className="flex min-h-screen flex-col pb-6 lg:min-h-0">
      <ScreenHeader
        title="Your Cart"
        back="/home"
        center
        right={
          lines.length > 0 && (
            <button onClick={clearCart} aria-label="Clear cart" className="grid h-9 w-9 place-items-center">
              <Icon name="trash" className="h-5 w-5" />
            </button>
          )
        }
      />

      {ready && lines.length === 0 ? (
        <EmptyState text="Your cart is empty. Find something good to rescue tonight." cta="Browse restaurants" href="/home" />
      ) : (
        <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[1fr_380px] lg:items-start lg:gap-6">
          {/* Items */}
          <section className="mx-4 rounded-3xl bg-white p-4 shadow-[0_2px_14px_rgba(120,70,10,.08)] lg:mx-0">
            <ul className="divide-y divide-line">
              {lines.map(({ l, qty }) => (
                <li key={l.id} className="flex items-center gap-3 py-3 first:pt-0">
                  <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-sand">
                    <FoodArt kind={l.art} className="h-full w-full p-0.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-bold">{l.name}</p>
                    <p className="truncate text-xs text-muted">{l.vendor}</p>
                    <p className="mt-1 text-[16px] font-semibold">₹{l.price}</p>
                  </div>
                  <div className="flex items-center gap-2 self-end">
                    <button
                      aria-label={`Fewer ${l.name}`}
                      onClick={() => setCartQty(l, qty - 1)}
                      className="grid h-8 w-8 place-items-center rounded-full bg-[#f6efe2] text-lg font-bold"
                    >
                      −
                    </button>
                    <span className="w-4 text-center text-[16px] font-bold" aria-live="polite">
                      {qty}
                    </span>
                    <button
                      aria-label={`More ${l.name}`}
                      onClick={() => setCartQty(l, qty + 1)}
                      disabled={qty >= available(l)}
                      className="grid h-8 w-8 place-items-center rounded-full bg-[#f6efe2] text-lg font-bold disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <Link href={addMoreHref} className="mt-1 flex items-center justify-between border-t border-line pt-4 text-[16px] font-medium">
              Add more items
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f6efe2]">
                <Icon name="plus" className="h-4 w-4" />
              </span>
            </Link>
          </section>

          {/* Order summary + checkout: a right-hand column on desktop */}
          <div className="flex flex-1 flex-col lg:sticky lg:top-6 lg:flex-none">
          <section className="mx-4 mt-4 rounded-3xl bg-white p-5 shadow-[0_2px_14px_rgba(120,70,10,.08)] lg:mx-0 lg:mt-0">
            <h2 className="text-[19px] font-extrabold text-forest">Order Summary</h2>
            <dl className="mt-3 space-y-2.5 text-[15px]">
              <div className="flex justify-between">
                <dt>Item Total</dt>
                <dd className="font-medium">₹{itemTotal}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  Delivery Fee <span className="text-xs text-muted">(skip it with pickup)</span>
                </dt>
                <dd className="font-medium">₹{DELIVERY_FEE}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3 text-[18px] font-extrabold">
                <dt>Total</dt>
                <dd>₹{total}</dd>
              </div>
            </dl>
            <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[#fbeccf] px-4 py-3 text-sm font-medium">
              <Icon name="tag" className="h-5 w-5 shrink-0 text-brand" />
              You save ₹{savings} with Dobara!
            </div>
          </section>

          <div className="mt-auto px-4 pt-6 lg:px-0">
            <Link
              href="/checkout"
              className="flex w-full items-center justify-center rounded-2xl bg-brand py-4 text-[17px] font-bold text-white shadow-[0_6px_16px_rgba(244,122,31,.35)] hover:bg-brand-dark"
            >
              Proceed to Checkout
            </Link>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
