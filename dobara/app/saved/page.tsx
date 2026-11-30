"use client";

import ListingCard from "@/components/ListingCard";
import VendorCard from "@/components/VendorCard";
import { EmptyState, ScreenHeader } from "@/components/ui";
import { LISTINGS, VENDORS } from "@/lib/data";
import { useStore } from "@/lib/store";

export default function Saved() {
  const { saved, ready } = useStore();
  const items = LISTINGS.filter((l) => saved.includes(l.id));
  const vendors = VENDORS.filter((v) => saved.includes(`v:${v.slug}`));
  const empty = ready && items.length === 0 && vendors.length === 0;

  return (
    <div className="pb-32">
      <ScreenHeader title="Saved" back="/profile" />
      {empty ? (
        <EmptyState text="Tap the heart on any restaurant or dish to keep an eye on it." cta="Browse restaurants" href="/home" />
      ) : (
        <>
          {vendors.length > 0 && (
            <section>
              <h2 className="px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">Restaurants</h2>
              <div className="mt-3 grid gap-3 px-4 md:grid-cols-2 lg:grid-cols-3">
                {vendors.map((v) => (
                  <VendorCard key={v.slug} v={v} />
                ))}
              </div>
            </section>
          )}
          {items.length > 0 && (
            <section className={vendors.length > 0 ? "mt-6" : ""}>
              <h2 className="px-4 text-[13px] font-bold uppercase tracking-[0.2em] text-muted">Dishes</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 px-4 md:grid-cols-3 lg:grid-cols-4">
                {items.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
