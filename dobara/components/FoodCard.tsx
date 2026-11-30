"use client";

import Link from "next/link";
import FoodArt from "./FoodArt";
import { Icon } from "./Icons";
import { DietDot, HeartButton } from "./ListingCard";
import { discountPct, pickupLabel, type Listing } from "@/lib/data";
import { useDist, useStore } from "@/lib/store";

/** Large photo-style card used in "Recommended for you" and the item list. */
export default function FoodCard({ l, wide = false }: { l: Listing; wide?: boolean }) {
  const { available, ready } = useStore();
  const dist = useDist();
  const left = ready ? available(l) : l.stock;
  const soldOut = left === 0;

  return (
    <Link href={`/food/${l.id}`} className={wide ? "block" : "block w-[250px] shrink-0"}>
      <div className="relative aspect-[1.5] overflow-hidden rounded-2xl bg-sand">
        <FoodArt kind={l.art} className={`h-full w-full p-3 ${soldOut ? "opacity-40 grayscale" : ""}`} />
        <span className="absolute left-0 top-3 rounded-r-md bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white">
          {soldOut ? "Sold out" : `${discountPct(l)}% OFF select items`}
        </span>
        <HeartButton id={l.id} className="absolute right-2.5 top-2.5" />
        <span className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-md bg-green-700 px-2 py-1 text-xs font-bold text-white">
          {l.rating.toFixed(1)}
          <svg viewBox="0 0 24 24" className="h-3 w-3 fill-white">
            <path d="m12 2.500 3 6.200 6.800.9-5 4.700 1.300 6.700L12 17.600 5.900 21l1.300-6.700-5-4.700 6.800-.9z" />
          </svg>
        </span>
        {!soldOut && (
          <span className="absolute bottom-2.5 right-2.5 rounded-md bg-white/90 px-2 py-1 text-[11px] font-bold text-forest">{left} left</span>
        )}
      </div>
      <div className="px-0.5 pt-2">
        <div className="flex items-center gap-1.5">
          <p className="flex-1 truncate text-[16px] font-bold">{l.name}</p>
          <DietDot veg={l.veg} />
        </div>
        <p className="truncate text-xs text-muted">{l.vendor} · {l.area}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[13px] font-semibold text-ink/80">
          <Icon name="bolt" className="h-3.5 w-3.5 text-green-700" />
          <span>Pickup {pickupLabel(l)}</span>
          <span className="text-muted">·</span>
          <span>{dist(l)} km</span>
        </div>
        <p className="mt-0.5 text-sm">
          <span className="font-display text-base font-bold">₹{l.price}</span>{" "}
          <span className="text-xs text-muted line-through">₹{l.originalPrice}</span>
        </p>
      </div>
    </Link>
  );
}
