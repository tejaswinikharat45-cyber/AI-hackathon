"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import FoodArt from "@/components/FoodArt";
import { Icon } from "@/components/Icons";
import { DietDot, HeartButton, Rating } from "@/components/ListingCard";
import { discountPct, fmtTime, pickupLabel, slugify } from "@/lib/data";
import { getListing, useDist, useStore } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Food />
    </Suspense>
  );
}

function Food() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { available, addToCart, cart, ready } = useStore();
  const dist = useDist();
  const [qty, setQty] = useState(1);
  const l = getListing(id);

  if (!l) {
    return (
      <div className="px-4 pt-20 text-center">
        <p className="text-muted">We couldn&apos;t find that item.</p>
        <Link href="/browse" className="mt-4 inline-block font-semibold text-brand">
          Back to browse
        </Link>
      </div>
    );
  }

  const left = ready ? available(l) : l.stock;
  const q = Math.min(qty, Math.max(left, 1));
  const inCart = ready ? (cart[l.id] ?? 0) : 0;

  return (
    <div className="pb-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8 lg:pt-6">
      <div className="relative h-72 overflow-hidden bg-sand md:mt-4 md:h-80 md:rounded-3xl lg:sticky lg:top-6 lg:mt-0 lg:h-[560px]">
        <Link
          href={`/restaurant/${slugify(l.vendor)}`}
          aria-label="Back"
          className="absolute left-4 top-5 z-10 grid h-10 w-10 place-items-center rounded-full bg-white shadow"
        >
          <Icon name="arrow" className="h-4 w-4 rotate-180" />
        </Link>
        <HeartButton id={l.id} className="absolute right-4 top-5 z-10 h-10! w-10!" />
        <FoodArt kind={l.art} className="h-full w-full p-8" eager />
      </div>

      <div className="relative -mt-6 rounded-t-3xl bg-white px-5 pb-6 pt-6 md:mt-3 md:rounded-3xl md:px-7 md:shadow-[0_2px_14px_rgba(120,70,10,.08)] lg:mt-0">
        <div className="flex items-start gap-2">
          <h1 className="font-display flex-1 text-2xl font-bold leading-tight">{l.name}</h1>
          <span className="mt-2">
            <DietDot veg={l.veg} />
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <Rating value={l.rating} reviews={l.reviews} />
          <span>·</span>
          <span>
            {l.vendor}, {l.area}
          </span>
          <span>·</span>
          <span>{dist(l)} km</span>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <span className="font-display text-3xl font-bold text-brand">₹{l.price}</span>
          <span className="text-lg text-muted line-through">₹{l.originalPrice}</span>
          <span className="rounded-md bg-forest-soft px-2.5 py-1 text-sm font-bold text-forest">{discountPct(l)}% OFF</span>
        </div>

        <p className="mt-3 text-[15px] leading-relaxed text-ink/80">{l.description}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {l.contains.map((c) => (
            <span key={c} className="rounded-full bg-sand px-3 py-1 text-xs font-semibold">
              {c}
            </span>
          ))}
        </div>
        <p className="mt-4 rounded-xl bg-amber-100/70 p-3 text-sm">
          <strong>Allergens:</strong> {l.allergens}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-sand px-3 py-2.5">
            <div className="text-xs text-muted">Prepared</div>
            <div className="font-semibold">{l.preparedAt}</div>
          </div>
          <div className="rounded-xl bg-sand px-3 py-2.5">
            <div className="text-xs text-muted">Best before</div>
            <div className="font-semibold">{l.bestBefore}</div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <span className="font-semibold">Quantity</span>
          <div className="flex items-center gap-4">
            <button
              aria-label="Decrease quantity"
              onClick={() => setQty(Math.max(1, q - 1))}
              disabled={q <= 1}
              className="grid h-9 w-9 place-items-center rounded-full border border-line text-lg font-bold disabled:opacity-40"
            >
              −
            </button>
            <span className="w-5 text-center font-display text-xl font-bold">{left === 0 ? 0 : q}</span>
            <button
              aria-label="Increase quantity"
              onClick={() => setQty(Math.min(left, q + 1))}
              disabled={q >= left}
              className="grid h-9 w-9 place-items-center rounded-full bg-brand text-lg font-bold text-white disabled:opacity-40"
            >
              +
            </button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-forest-soft p-3.5">
          <Icon name="clock" className="h-7 w-7 shrink-0 text-forest" />
          <div className="text-sm">
            <p className="font-bold text-forest">Pickup before {fmtTime(l.pickupEnd)} today</p>
            <p className="text-forest/70">
              Window {pickupLabel(l)} · {left} left
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            addToCart(l, q);
            router.push("/cart");
          }}
          disabled={left === 0}
          className="mt-5 w-full rounded-xl bg-brand py-4 text-base font-bold text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-muted/40"
        >
          {left === 0 ? "Sold out" : `Add to Cart · ₹${q * l.price}`}
        </button>
        {inCart > 0 && (
          <Link href="/cart" className="mt-3 block text-center text-sm font-semibold text-forest">
            {inCart} already in your cart · View cart
          </Link>
        )}
        <p className="mt-3 text-xs text-muted">
          The kitchen prepares and is responsible for the food; Dobara only connects you.
        </p>
      </div>
    </div>
  );
}
