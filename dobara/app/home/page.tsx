"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icons";
import VendorCard from "@/components/VendorCard";
import { VENDORS, categoryEmoji } from "@/lib/data";
import { useStore } from "@/lib/store";

const SLIDES = [
  { title: "Good Food. Again.", sub: "Order your favourites with Dobara!", cta: "Order Now", href: "/browse", img: "/food/chicken-biryani.jpg" },
  { title: "Fresh Bakes, Half Price.", sub: "Rescued from tonight's ovens.", cta: "Explore", href: "/browse?cat=Bakery", img: "/food/bakery-bag.jpg" },
  { title: "Feed Someone Tonight.", sub: "Add a free meal for an NGO.", cta: "Donate", href: "/donate", img: "/food/veg-thali.jpg" },
];

// Four on phones; eight on tablets and desktops.
const TILES = ["Pizza", "Biryani", "Cake", "Momo", "Pav Bhaji", "Desserts", "Bakery", "Thali"];

export default function Home() {
  const router = useRouter();
  const { location, vegMode } = useStore();
  const [q, setQ] = useState("");
  const [slide, setSlide] = useState(0);
  const carousel = useRef<HTMLDivElement>(null);

  // Auto-advance the hero (skipped for reduced motion).
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      const el = carousel.current;
      if (!el) return;
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % SLIDES.length;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
    }, 4500);
    return () => clearInterval(t);
  }, []);

  // Top rated first; Veg Mode hides non-veg dishes (and kitchens left with nothing).
  const vendors = useMemo(
    () =>
      VENDORS.map((v) => ({ ...v, items: vegMode ? v.items.filter((i) => i.veg) : v.items }))
        .filter((v) => v.items.length > 0)
        .sort((a, b) => b.rating - a.rating),
    [vegMode],
  );

  return (
    <div className="pb-32">
      {/* Header */}
      <header className="flex items-center gap-2 px-4 pt-5">
        {/* Back to the intro screen (replays the intro animation) */}
        <Link href="/" aria-label="Back to intro" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white shadow-sm">
          <Icon name="arrow" className="h-4 w-4 rotate-180" />
        </Link>
        <Link href="/location" aria-label="Change location" className="min-w-0 max-w-[9rem] shrink-0">
          <span className="block text-[12px] leading-tight text-muted">Delivering to</span>
          <span className="flex items-center gap-1">
            <Icon name="pin" className="h-[18px] w-[18px] shrink-0 fill-forest text-forest" />
            <span className="truncate text-[17px] font-bold leading-tight text-forest">{location.label}</span>
            <Icon name="chevron" className="h-4 w-4 shrink-0 text-forest" />
          </span>
        </Link>
        <Link href="/home" aria-label="Dobara home" className="flex min-w-0 flex-1 justify-center lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/dobara-logo.png" alt="Dobara" width={1000} height={246} className="h-auto w-[78px]" />
        </Link>
        <span className="hidden flex-1 lg:block" />
        <Link href="/orders" aria-label="Orders" className="grid h-10 w-10 shrink-0 place-items-center rounded-full">
          <Icon name="bell" className="h-6 w-6" />
        </Link>
      </header>

      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/browse${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
        className="mx-4 mt-4 flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-[0_2px_12px_rgba(120,70,10,.08)]"
      >
        <Icon name="search" className="h-5 w-5 shrink-0 text-ink/70" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for restaurants or cuisines..."
          aria-label="Search for restaurants or cuisines"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
        />
      </form>

      {/* Hero */}
      <section className="mt-4">
        <div
          ref={carousel}
          onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
        >
          {SLIDES.map((s) => (
            <div key={s.title} className="w-full shrink-0 snap-center px-4">
              <div className="relative h-[168px] overflow-hidden rounded-3xl bg-gradient-to-br from-[#fbefd9] via-[#f4ead0] to-[#e1ebc9] shadow-[0_2px_12px_rgba(120,70,10,.08)] md:h-[230px] lg:h-[270px]">
                {/* leaf decoration */}
                <svg viewBox="0 0 120 120" className="absolute -bottom-4 left-[38%] h-28 w-28 text-[#a9c78a]/60" aria-hidden>
                  <path d="M10 110C10 50 50 10 110 10c0 60-40 100-100 100z" fill="currentColor" />
                </svg>
                <div className="relative z-10 flex h-full max-w-[56%] flex-col justify-center pl-5 md:pl-8 lg:pl-10">
                  <p className="text-[22px] font-extrabold leading-tight tracking-tight text-forest md:text-[32px] lg:text-[40px]">{s.title}</p>
                  <p className="mt-1 text-[13px] leading-snug text-ink/80 md:mt-2 md:text-base lg:text-lg">{s.sub}</p>
                  <Link href={s.href} className="mt-3 w-fit rounded-full bg-forest px-5 py-2.5 text-sm font-bold text-white md:mt-5 md:px-7 md:py-3 md:text-base">
                    {s.cta}
                  </Link>
                </div>
                <div className="absolute inset-y-0 right-0 w-[46%] overflow-hidden rounded-l-[84px] md:rounded-l-[120px] lg:w-[48%]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt="" className="h-full w-full object-cover" />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-2.5 flex justify-center gap-1.5" aria-hidden>
          {SLIDES.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === slide ? "w-4 bg-forest" : "w-1.5 bg-forest/25"}`} />
          ))}
        </div>
      </section>

      {/* Popular categories */}
      <section className="mt-5">
        <div className="flex items-center justify-between px-4">
          <h2 className="text-[19px] font-bold text-forest">Popular Categories</h2>
          <Link href="/categories" className="flex items-center gap-0.5 text-sm font-medium text-ink/80">
            See all <Icon name="arrow" className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-3 px-4 md:grid-cols-8">
          {TILES.map((c, i) => (
            <Link
              key={c}
              href={`/browse?cat=${encodeURIComponent(c)}`}
              className={`flex-col items-center gap-1.5 rounded-2xl bg-[#fbe9cf] px-1 pb-2.5 pt-3 shadow-[0_2px_8px_rgba(120,70,10,.06)] transition-transform hover:-translate-y-0.5 ${i < 4 ? "flex" : "hidden md:flex"}`}
            >
              <span className="text-[34px] leading-none">{categoryEmoji(c)}</span>
              <span className="text-[12px] font-semibold text-ink/85">{c}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Top rated restaurants */}
      <section className="mt-6">
        <div className="flex items-center justify-between px-4">
          <h2 className="text-[19px] font-bold text-forest">Top Rated Restaurants</h2>
          <Link href="/browse" className="flex items-center gap-0.5 text-sm font-medium text-ink/80">
            See all <Icon name="arrow" className="h-3.5 w-3.5" />
          </Link>
        </div>
        {vendors.length === 0 ? (
          <p className="mx-4 mt-3 rounded-2xl bg-white p-6 text-center text-sm text-muted">
            No vegetarian dishes available right now. Turn off Veg Mode in your profile to see everything.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 px-4 md:grid-cols-2 lg:grid-cols-3">
            {vendors.map((v) => (
              <VendorCard key={v.slug} v={v} />
            ))}
          </div>
        )}
      </section>

      {/* Donate */}
      <Link href="/donate" className="mx-4 mt-5 flex items-center gap-3 rounded-2xl bg-forest p-4 text-white lg:hidden">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand">
          <Icon name="gift" className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold leading-tight">Donate a meal</span>
          <span className="block text-[13px] leading-snug text-white/80">NGOs have ordered food. Add free extra meals on top.</span>
        </span>
        <Icon name="arrow" className="h-5 w-5 shrink-0" />
      </Link>
    </div>
  );
}
