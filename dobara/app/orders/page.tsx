"use client";

import Link from "next/link";
import FoodArt from "@/components/FoodArt";
import { EmptyState, ScreenHeader } from "@/components/ui";
import { STATUS_LABEL, getListing, useStore } from "@/lib/store";

export default function Orders() {
  const { orders, ready, remote, user, authReady } = useStore();
  return (
    <div className="pb-28">
      <ScreenHeader title="Orders" back={null} />
      {ready && remote && authReady && !user ? (
        <EmptyState text="Log in to see your orders." cta="Log in" href="/login?next=/orders" />
      ) : ready && orders.length === 0 ? (
        <EmptyState text="No orders yet. Rescue your first box tonight." cta="Browse food" href="/browse" />
      ) : (
        <ul className="grid gap-3 px-4 md:grid-cols-2">
          {orders.map((o) => {
            const first = getListing(o.items[0].listingId);
            const count = o.items.reduce((n, i) => n + i.qty, 0);
            return (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-sand">
                    {first && <FoodArt kind={first.art} className="h-full w-full p-1" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold">{first?.vendor}</p>
                    <p className="text-xs text-muted">
                      {count} {count === 1 ? "item" : "items"} · ₹{o.total}
                    </p>
                    <p className="font-mono text-[11px] text-muted">{o.id}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      o.status === "cancelled"
                        ? "bg-red-100 text-red-800"
                        : o.status === "collected"
                          ? "bg-green-100 text-green-800"
                          : "bg-brand/10 text-brand"
                    }`}
                  >
                    {STATUS_LABEL[o.status]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
