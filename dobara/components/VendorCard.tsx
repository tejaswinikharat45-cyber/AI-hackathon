"use client";

import Link from "next/link";
import FoodArt from "./FoodArt";
import { HeartButton } from "./ListingCard";
import { etaRange, reviewsLabel, type Vendor } from "@/lib/data";
import { useDist } from "@/lib/store";

export function RatingStar({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} fill-amber-400`} aria-hidden>
      <path d="m12 2.500 3 6.200 6.800.9-5 4.700 1.300 6.700L12 17.600 5.900 21l1.300-6.700-5-4.700 6.800-.9z" />
    </svg>
  );
}

/** Restaurant row card: photo, name, rating, delivery time. */
export default function VendorCard({ v }: { v: Vendor }) {
  const dist = useDist();
  const [lo, hi] = etaRange(dist(v.items[0]));

  return (
    <Link
      href={`/restaurant/${v.slug}`}
      className="flex gap-3 rounded-2xl bg-white p-2.5 shadow-[0_2px_12px_rgba(120,70,10,.08)] transition-shadow hover:shadow-md"
    >
      <div className="h-[88px] w-[100px] shrink-0 overflow-hidden rounded-xl bg-sand">
        <FoodArt kind={v.cover} className="h-full w-full p-1" />
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-start gap-2">
          <p className="flex-1 truncate text-[16px] font-bold leading-tight">{v.name}</p>
          <HeartButton id={`v:${v.slug}`} className="h-7! w-7! shadow-none!" />
        </div>
        <p className="mt-1 flex items-center gap-1 text-[13px] text-ink/75">
          <RatingStar />
          <span className="font-semibold">{v.rating.toFixed(1)}</span>
          <span className="text-muted">({reviewsLabel(v.reviews)})</span>
          <span className="text-muted">•</span>
          <span>
            {lo}-{hi} min
          </span>
        </p>
        <p className="mt-0.5 truncate text-xs text-muted">{v.categories.slice(0, 3).join(" · ")}</p>
        <p className="mt-1 text-xs font-bold text-forest">Up to {v.maxDiscount}% off</p>
      </div>
    </Link>
  );
}
