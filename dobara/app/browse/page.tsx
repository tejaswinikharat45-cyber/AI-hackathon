"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import FoodArt from "@/components/FoodArt";
import { Icon } from "@/components/Icons";
import { DietDot, Rating } from "@/components/ListingCard";
import { ScreenHeader } from "@/components/ui";
import { CATEGORIES, LISTINGS, POPULAR_CATEGORIES, discountPct, type Category } from "@/lib/data";
import { useDist, useStore } from "@/lib/store";

type Sort = "nearest" | "price" | "soonest";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Browse />
    </Suspense>
  );
}

function Browse() {
  const router = useRouter();
  const params = useSearchParams();
  const { available, ready } = useStore();
  const dist = useDist();
  const q = params.get("q") ?? "";
  const cat = CATEGORIES.find((c) => c === params.get("cat")) ?? null;
  const [vegOnly, setVegOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("nearest");
  const [filters, setFilters] = useState(false);

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`/browse${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  // Quick chips: the chosen category is pinned first so it's always visible, then the popular ones.
  const chips = ["All", ...(cat ? [cat] : []), ...POPULAR_CATEGORIES.filter((c) => c !== cat)];

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return LISTINGS.filter((l) => {
      if (cat && l.category !== cat) return false;
      if (vegOnly && !l.veg) return false;
      return !term || [l.name, l.vendor, l.area, l.category].some((s) => s.toLowerCase().includes(term));
    }).sort((a, b) =>
      sort === "nearest"
        ? dist(a) - dist(b)
        : sort === "price"
          ? a.price - b.price
          : a.pickupStart.localeCompare(b.pickupStart),
    );
  }, [q, cat, vegOnly, sort, dist]);

  return (
    <div className="pb-28">
      <ScreenHeader
        title="Restaurants"
        right={
          <button
            onClick={() => setFilters((f) => !f)}
            aria-label="Filters"
            aria-pressed={filters}
            className={`grid h-9 w-9 place-items-center rounded-full border border-line ${filters ? "bg-brand text-white" : "bg-white"}`}
          >
            <Icon name="sort" className="h-4 w-4" />
          </button>
        }
      />

      <label className="mx-4 flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3">
        <Icon name="search" className="h-4 w-4 text-muted" />
        <input
          value={q}
          onChange={(e) => update("q", e.target.value || null)}
          placeholder="Search for food..."
          aria-label="Search for food"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </label>

      {filters && (
        <div className="mx-4 mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3">
          <button
            onClick={() => setVegOnly((v) => !v)}
            aria-pressed={vegOnly}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
              vegOnly ? "border-green-600 bg-green-600 text-white" : "border-line"
            }`}
          >
            <Icon name="leaf" className="h-4 w-4" /> Veg only
          </button>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Sort by"
            className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold"
          >
            <option value="nearest">Nearest first</option>
            <option value="price">Price: low to high</option>
            <option value="soonest">Pickup soonest</option>
          </select>
        </div>
      )}

      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {chips.map((c) => {
          const on = (c === "All" && !cat) || c === cat;
          return (
            <button
              key={c}
              onClick={() => update("cat", c === "All" ? null : (c as Category))}
              className={`shrink-0 rounded-full px-4 py-1.5 text-[13px] font-semibold ${
                on ? "bg-brand text-white" : "border border-line bg-white"
              }`}
            >
              {c}
            </button>
          );
        })}
        <Link href="/categories" className="shrink-0 rounded-full border border-dashed border-brand/60 px-4 py-1.5 text-[13px] font-semibold text-brand">
          More +
        </Link>
      </div>

      {results.length === 0 ? (
        <p className="mx-4 mt-6 rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted">
          Nothing matches that yet. Try clearing a filter, new surplus is listed every evening.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-line px-4 md:grid md:grid-cols-2 md:gap-x-8 md:divide-y-0 lg:grid-cols-3">
          {results.map((l) => {
            const left = ready ? available(l) : l.stock;
            return (
              <li key={l.id} className="md:border-b md:border-line">
                <Link href={`/food/${l.id}`} className="flex gap-3 py-3">
                  <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-sand">
                    <FoodArt kind={l.art} className={`h-full w-full p-1 ${left === 0 ? "opacity-40 grayscale" : ""}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <p className="flex-1 truncate text-[15px] font-bold">{l.vendor}</p>
                      <span className="rounded-md bg-brand px-2 py-0.5 text-[10px] font-bold text-white">
                        {left === 0 ? "Sold out" : `${left} left`}
                      </span>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                      {dist(l)} km • <Rating value={l.rating} />
                      <DietDot veg={l.veg} />
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">{l.name}</p>
                    <p className="mt-0.5 text-xs font-bold">
                      Up to {discountPct(l)}% off · <span className="text-brand">₹{l.price}</span>
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
