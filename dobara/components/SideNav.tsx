"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icons";
import { LISTINGS } from "@/lib/data";
import { useStore } from "@/lib/store";

/** Desktop navigation (hidden below the lg breakpoint, where the bottom bar takes over). */
export default function SideNav() {
  const path = usePathname();
  const { orders, cart, ready } = useStore();
  if (path === "/" || path === "/onboarding") return null; // intro screens are full-screen

  const activeOrder = ready ? orders.find((o) => o.status !== "collected" && o.status !== "cancelled") : undefined;
  const cartCount = ready ? LISTINGS.reduce((n, l) => n + (cart[l.id] ?? 0), 0) : 0;

  const links = [
    { href: "/home", label: "Home", icon: "home", on: path === "/home" || path === "/browse" || path.startsWith("/restaurant") || path.startsWith("/food") || path === "/categories" },
    { href: "/orders", label: "Orders", icon: "calendar", on: path === "/orders" },
    { href: activeOrder ? `/orders/${activeOrder.id}` : "/orders", label: "Track", icon: "pin", on: /^\/orders\/[^/]+/.test(path), dot: !!activeOrder },
    { href: "/donate", label: "Donate", icon: "gift", on: path.startsWith("/donat") },
    { href: "/cart", label: "Cart", icon: "tag", on: path === "/cart" || path === "/checkout", badge: cartCount },
    { href: "/profile", label: "Profile", icon: "user", on: path === "/profile" || path === "/saved" || path === "/location" },
    { href: "/help", label: "Help", icon: "help", on: path === "/help" },
  ];

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-4 py-6 lg:flex">
      <Link href="/home" aria-label="Dobara home" className="px-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/dobara-logo.png" alt="Dobara" width={1000} height={246} className="h-auto w-[130px]" />
        <p className="mt-1 text-xs font-medium text-muted">Good Food. Again.</p>
      </Link>

      <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
        {links.map((l) => (
          <Link
            key={l.label}
            href={l.href}
            aria-current={l.on ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors ${
              l.on ? "bg-brand text-white" : "text-ink hover:bg-sand"
            }`}
          >
            <span className="relative">
              <Icon name={l.icon} className="h-5 w-5" />
              {l.dot && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand" />}
            </span>
            <span className="flex-1">{l.label}</span>
            {!!l.badge && l.badge > 0 && (
              <span className={`rounded-full px-2 text-xs font-bold ${l.on ? "bg-white/25" : "bg-brand text-white"}`}>{l.badge}</span>
            )}
          </Link>
        ))}
      </nav>

      <Link href="/donate" className="mt-auto rounded-2xl bg-forest p-4 text-white">
        <p className="text-lg font-bold leading-tight">Donate a meal</p>
        <p className="mt-1 text-xs text-white/80">NGOs have ordered food. Add free extra meals on top.</p>
      </Link>
    </aside>
  );
}
