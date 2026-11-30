"use client";

import Link from "next/link";
import { discountPct, type Listing } from "@/lib/data";
import { useDist, useStore } from "@/lib/store";
import FoodArt from "./FoodArt";
import { Icon } from "./Icons";

export function HeartButton({ id, className = "" }: { id: string; className?: string }) {
  const { saved, toggleSaved } = useStore();
  const on = saved.includes(id);
  return (
    <button
      aria-label={on ? "Remove from saved" : "Save listing"}
      aria-pressed={on}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleSaved(id);
      }}
      className={`grid h-9 w-9 place-items-center rounded-full bg-white shadow-sm transition-transform hover:scale-105 active:scale-95 ${className}`}
    >
      <svg viewBox="0 0 24 24" className={`h-[18px] w-[18px] ${on ? "fill-brand text-brand" : "fill-none text-ink"}`} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M12 20.5s-8-4.9-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.7-8 10.6-8 10.6z" />
      </svg>
    </button>
  );
}

export function DietDot({ veg }: { veg: boolean }) {
  return (
    <span
      title={veg ? "Vegetarian" : "Non-vegetarian"}
      className={`grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border-2 ${veg ? "border-green-600" : "border-red-700"}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${veg ? "bg-green-600" : "bg-red-700"}`} />
    </span>
  );
}

export function Rating({ value, reviews }: { value: number; reviews?: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold">
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-amber-400">
        <path d="m12 2.500 3 6.200 6.800.9-5 4.700 1.300 6.700L12 17.600 5.900 21l1.300-6.700-5-4.700 6.800-.9z" />
      </svg>
      {value.toFixed(1)}
      {reviews !== undefined && <span className="font-normal text-muted">({reviews >= 1000 ? `${(reviews / 1000).toFixed(1)}k` : reviews})</span>}
    </span>
  );
}

export default function ListingCard({ listing: l }: { listing: Listing }) {
  const { available, ready } = useStore();
  const dist = useDist();
  const left = ready ? available(l) : l.stock;
  const soldOut = left === 0;

  return (
    <Link
      href={`/food/${l.id}`}
      className="group flex flex-col rounded-2xl border border-line bg-white p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[5/4] overflow-hidden rounded-xl bg-sand">
        <span className="absolute left-2 top-2 z-10 rounded-md bg-brand px-2 py-0.5 text-[11px] font-bold text-white">
          {soldOut ? "Sold out" : `${discountPct(l)}% OFF`}
        </span>
        <HeartButton id={l.id} className="absolute right-2 top-2 z-10" />
        {!soldOut && (
          <span className="absolute bottom-2 left-2 z-10 rounded-md bg-forest px-2 py-0.5 text-[11px] font-semibold text-white">
            {left} left
          </span>
        )}
        <FoodArt
          kind={l.art}
          className={`h-full w-full p-2 transition-transform group-hover:scale-105 ${soldOut ? "opacity-40 grayscale" : ""}`}
        />
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        <div className="flex items-start gap-1.5">
          <h3 className="flex-1 text-[15px] font-bold leading-snug">{l.name}</h3>
          <span className="mt-0.5">
            <DietDot veg={l.veg} />
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          {l.vendor} · {l.area}
        </p>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
          <Rating value={l.rating} />
          <span>·</span>
          <span>{dist(l)} km</span>
        </div>
        <div className="mt-auto flex items-end justify-between pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-xl font-bold">₹{l.price}</span>
            <span className="text-xs text-muted line-through">₹{l.originalPrice}</span>
          </div>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-forest text-white transition-colors group-hover:bg-brand">
            <Icon name="plus" className="h-4 w-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}
