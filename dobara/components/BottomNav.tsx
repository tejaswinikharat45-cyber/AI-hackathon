"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icons";
import { useStore } from "@/lib/store";

/**
 * Bottom bar like the reference design: Home, Orders, Track, Donate, Profile.
 * "Track" jumps straight to your latest active order. Sits outside any blur element so `fixed` stays pinned.
 */
export default function BottomNav() {
  const path = usePathname();
  const { orders, ready } = useStore();
  const show = ["/home", "/orders", "/donate", "/profile", "/saved", "/categories", "/browse", "/help"].includes(path);
  if (!show) return null;

  const activeOrder = ready ? orders.find((o) => o.status !== "collected" && o.status !== "cancelled") : undefined;
  const trackHref = activeOrder ? `/orders/${activeOrder.id}` : "/orders";

  const tabs = [
    { key: "home", href: "/home", label: "Home", icon: "home", on: path === "/home" || path === "/browse" || path === "/categories" },
    { key: "orders", href: "/orders", label: "Orders", icon: "calendar", on: path === "/orders" },
    { key: "track", href: trackHref, label: "Track", icon: "pin", on: false, dot: !!activeOrder },
    { key: "donate", href: "/donate", label: "Donate", icon: "gift", on: path === "/donate" },
    { key: "profile", href: "/profile", label: "Profile", icon: "user", on: path === "/profile" || path === "/saved" || path === "/help" },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[430px] -translate-x-1/2 rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(90,50,10,.10)] sm:max-w-[720px] lg:hidden"
    >
      <div className="grid grid-cols-5 px-2 pt-2.5 pb-2">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={t.on ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-1 text-[11px] font-semibold ${t.on ? "text-brand" : "text-ink/70"}`}
          >
            <span className="relative">
              <Icon name={t.icon} className={`h-6 w-6 ${t.on ? "fill-brand/15" : ""}`} />
              {t.dot && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand" />}
            </span>
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
