"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useState } from "react";
import FoodArt from "@/components/FoodArt";
import { Icon } from "@/components/Icons";
import { DietDot, HeartButton } from "@/components/ListingCard";
import { RatingStar } from "@/components/VendorCard";
import { LISTINGS, etaRange, reviewsLabel, vendorBySlug } from "@/lib/data";
import { useDist, useStore } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Restaurant />
    </Suspense>
  );
}

// Sample reviews for the demo. Replace with real ones when reviews are built.
const SAMPLE_REVIEWS = [
  { who: "Aarav S.", stars: 5, text: "Fresh, hot and honestly a steal at this price. Collected it in two minutes." },
  { who: "Meera K.", stars: 4, text: "Great portion size. Loved that it was food that would have been wasted." },
  { who: "Rohan P.", stars: 5, text: "Packed well and the staff were lovely. Will order again tomorrow night." },
];

function Restaurant() {
  const { slug } = useParams<{ slug: string }>();
  const { cart, addToCart, setCartQty, available, vegMode, ready } = useStore();
  const dist = useDist();
  const [tab, setTab] = useState<"menu" | "reviews">("menu");
  const [note, setNote] = useState("");

  const v = vendorBySlug(slug);
  if (!v) {
    return (
      <div className="px-4 pt-20 text-center">
        <p className="text-muted">We couldn&apos;t find that restaurant.</p>
        <Link href="/home" className="mt-4 inline-block font-semibold text-brand">
          Back to home
        </Link>
      </div>
    );
  }

  const items = vegMode ? v.items.filter((i) => i.veg) : v.items;
  const [lo, hi] = etaRange(dist(v.items[0]));
  const cartCount = ready ? Object.values(cart).reduce((n, q) => n + q, 0) : 0;
  const cartTotal = ready ? LISTINGS.reduce((n, l) => n + (cart[l.id] ?? 0) * l.price, 0) : 0;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: `${v.name} on Dobara`, url });
      else {
        await navigator.clipboard.writeText(url);
        setNote("Link copied");
        setTimeout(() => setNote(""), 2000);
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <div className="pb-28">
      {/* Hero photo */}
      <div className="relative h-60 overflow-hidden bg-sand md:mt-4 md:h-72 md:rounded-3xl lg:h-80">
        <FoodArt kind={v.cover} className="h-full w-full" eager />
        <Link href="/home" aria-label="Back" className="absolute left-4 top-5 grid h-10 w-10 place-items-center rounded-full bg-white shadow">
          <Icon name="arrow" className="h-5 w-5 rotate-180" />
        </Link>
        <div className="absolute right-4 top-5 flex gap-2">
          <button onClick={share} aria-label="Share" className="grid h-10 w-10 place-items-center rounded-full bg-white shadow">
            <Icon name="share" className="h-[18px] w-[18px]" />
          </button>
          <HeartButton id={`v:${v.slug}`} className="h-10! w-10!" />
        </div>
        <span className="absolute bottom-10 right-4 rounded-lg bg-black/60 px-3 py-1.5 text-sm font-semibold text-white">
          {lo}-{hi} min
        </span>
        {note && (
          <span role="status" className="absolute left-1/2 top-6 -translate-x-1/2 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white">
            {note}
          </span>
        )}
      </div>

      <div className="relative -mt-6 rounded-t-3xl bg-white px-5 pt-5 md:mt-3 md:rounded-3xl md:px-7 md:pb-4 md:shadow-[0_2px_14px_rgba(120,70,10,.08)]">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-forest">{v.name}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-[15px]">
          <RatingStar className="h-4 w-4" />
          <span className="font-bold">{v.rating.toFixed(1)}</span>
          <span className="text-muted">({reviewsLabel(v.reviews)} ratings)</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {v.categories.map((c) => (
            <span key={c} className="rounded-full bg-[#f6efe2] px-3 py-1 text-[13px] font-medium text-ink/80">
              {c}
            </span>
          ))}
          <span className="rounded-full bg-forest-soft px-3 py-1 text-[13px] font-bold text-forest">Up to {v.maxDiscount}% off</span>
        </div>
        <p className="mt-3 text-[15px] leading-snug text-ink/75">{v.description}</p>

        {/* Tabs */}
        <div className="mt-4 grid grid-cols-2 border-b border-line" role="tablist">
          {(
            [
              ["menu", "Menu"],
              ["reviews", `Reviews (${reviewsLabel(v.reviews)})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-[3px] py-3 text-[15px] font-bold transition-colors ${
                tab === k ? "border-brand text-brand" : "border-transparent text-ink/70"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "menu" ? (
          <section className="pb-4 pt-5">
            <h2 className="text-lg font-bold text-forest">Recommended</h2>
            {items.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-[#faf5ea] p-6 text-center text-sm text-muted">No vegetarian dishes here. Turn off Veg Mode in your profile.</p>
            ) : (
              <ul className="mt-3 grid gap-3 md:grid-cols-2">
                {items.map((l) => {
                  const left = ready ? available(l) : l.stock;
                  const qty = ready ? (cart[l.id] ?? 0) : 0;
                  return (
                    <li key={l.id} className="flex gap-3 rounded-2xl bg-white p-3 shadow-[0_2px_12px_rgba(120,70,10,.09)] ring-1 ring-line/60">
                      <Link href={`/food/${l.id}`} className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-sand">
                        <FoodArt kind={l.art} className={`h-full w-full ${left === 0 ? "opacity-40 grayscale" : ""}`} />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <Link href={`/food/${l.id}`} className="flex items-center gap-1.5">
                          <p className="truncate text-[16px] font-bold leading-tight">{l.name}</p>
                          <DietDot veg={l.veg} />
                        </Link>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{l.description}</p>
                        <div className="mt-auto flex items-end justify-between pt-2">
                          <p>
                            <span className="text-[17px] font-extrabold">₹{l.price}</span>{" "}
                            <span className="text-xs text-muted line-through">₹{l.originalPrice}</span>
                          </p>
                          {left === 0 ? (
                            <span className="rounded-full bg-line px-4 py-2 text-sm font-bold text-muted">Sold out</span>
                          ) : qty === 0 ? (
                            <button
                              onClick={() => addToCart(l, 1)}
                              className="flex items-center gap-1 rounded-full bg-brand px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-brand-dark"
                              aria-label={`Add ${l.name} to cart`}
                            >
                              Add <Icon name="plus" className="h-4 w-4" />
                            </button>
                          ) : (
                            <span className="flex items-center gap-2.5 rounded-full border border-brand px-1.5 py-1">
                              <button aria-label={`Fewer ${l.name}`} onClick={() => setCartQty(l, qty - 1)} className="grid h-7 w-7 place-items-center rounded-full font-bold text-brand">
                                −
                              </button>
                              <span className="w-4 text-center text-sm font-bold" aria-live="polite">
                                {qty}
                              </span>
                              <button
                                aria-label={`More ${l.name}`}
                                onClick={() => setCartQty(l, qty + 1)}
                                disabled={qty >= left}
                                className="grid h-7 w-7 place-items-center rounded-full bg-brand font-bold text-white disabled:opacity-40"
                              >
                                +
                              </button>
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : (
          <section className="pb-4 pt-5">
            <ul className="space-y-3">
              {SAMPLE_REVIEWS.map((r) => (
                <li key={r.who} className="rounded-2xl bg-[#faf5ea] p-4">
                  <div className="flex items-center justify-between">
                    <p className="font-bold">{r.who}</p>
                    <p className="flex">
                      {Array.from({ length: r.stars }).map((_, i) => (
                        <RatingStar key={i} className="h-4 w-4" />
                      ))}
                    </p>
                  </div>
                  <p className="mt-1 text-sm leading-snug text-ink/80">{r.text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">Sample reviews for the demo.</p>
          </section>
        )}
      </div>

      {/* Cart bar */}
      {cartCount > 0 && (
        <Link
          href="/cart"
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-32px)] max-w-[398px] -translate-x-1/2 items-center justify-between rounded-2xl bg-forest px-5 py-3.5 text-white shadow-xl md:max-w-[560px] lg:left-[calc(50%+7.5rem)]"
        >
          <span className="text-sm font-semibold">
            {cartCount} {cartCount === 1 ? "item" : "items"} · ₹{cartTotal}
          </span>
          <span className="flex items-center gap-1 text-sm font-bold">
            View cart <Icon name="arrow" className="h-4 w-4" />
          </span>
        </Link>
      )}
    </div>
  );
}
