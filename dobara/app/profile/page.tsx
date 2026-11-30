"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { useStore } from "@/lib/store";

function SectionTitle({ children }: { children: string }) {
  return (
    <h2 className="mb-1 flex items-center gap-2.5 px-4 pt-4 font-display text-lg font-bold">
      <span className="h-6 w-1 rounded-full bg-brand" />
      {children}
    </h2>
  );
}

function Row({
  icon,
  label,
  href,
  right,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  href?: string;
  right?: React.ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="grid h-6 w-6 shrink-0 place-items-center text-ink/80">{icon}</span>
      <span className="flex-1 text-[17px]">{label}</span>
      {right}
      {(href || onClick) && !right && <Icon name="arrow" className="h-5 w-5 text-muted" />}
    </>
  );
  const cls = "flex w-full items-center gap-4 py-4 text-left";
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <button onClick={onClick} className={cls} disabled={!onClick}>
      {inner}
    </button>
  );
}

export default function Profile() {
  const router = useRouter();
  const { orders, saved, name: rawName, setName, vegMode, setVegMode, location, addresses, donations, remote, user, signOut } = useStore();
  const name = rawName || (remote && !user ? "Guest" : "Demo Customer");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  const collected = orders.filter((o) => o.status === "collected");
  const meals = collected.reduce((n, o) => n + o.items.reduce((m, i) => m + i.qty, 0), 0);
  const savedRs = collected.reduce((n, o) => n + o.savings, 0);
  const tier = meals >= 10 ? "Gold rescuer" : meals >= 3 ? "Silver rescuer" : "New rescuer";

  const logout = async () => {
    if (remote && !user) return router.push("/login?next=/profile");
    if (remote) await signOut();
    router.push("/");
  };

  return (
    <div className="pb-32 lg:mx-auto lg:max-w-2xl">
      <header className="px-4 pb-3 pt-5">
        <Link href="/home" aria-label="Back" className="grid h-9 w-9 place-items-center rounded-full border border-line bg-white">
          <Icon name="arrow" className="h-4 w-4 rotate-180" />
        </Link>
      </header>

      {/* Profile card */}
      <section className="relative mx-4 overflow-hidden rounded-3xl bg-forest text-white">
        <svg className="absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
          <defs>
            <pattern id="diamonds" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M22 4 40 22 22 40 4 22z" fill="none" stroke="#f3d28a" strokeWidth="1.2" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#diamonds)" />
        </svg>

        <div className="relative flex items-center gap-4 p-5">
          <div className="grid h-[88px] w-[88px] shrink-0 place-items-center rounded-full border-4 border-[#e2b25a] bg-[#fff3d6] font-display text-5xl font-bold text-[#b5701b]">
            {(name || "D").trim().charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            {editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setName(draft);
                  setEditing(false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={30}
                  aria-label="Your name"
                  className="min-w-0 flex-1 rounded-xl bg-white/15 px-3 py-2 text-lg font-bold text-white outline-none placeholder:text-white/50"
                  placeholder="Your name"
                />
                <button type="submit" className="rounded-xl bg-brand px-3 py-2 text-sm font-bold">
                  Save
                </button>
              </form>
            ) : (
              <>
                <p className="break-words font-display text-2xl font-bold leading-tight">{name}</p>
                {user && <p className="break-all text-xs text-white/70">{user.email}</p>}
                {remote && !user ? null : <button
                  onClick={() => {
                    setDraft(name);
                    setEditing(true);
                  }}
                  className="mt-3 flex items-center gap-1 text-[15px] font-medium text-white/90"
                >
                  Edit profile <span aria-hidden>▸</span>
                </button>}
              </>
            )}
          </div>
        </div>

        <Link href="/orders" className="relative flex items-center gap-3 border-t border-white/10 px-5 py-4">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#e2b25a]/25 text-[#f3d28a]">
            <Icon name="leaf" className="h-5 w-5" />
          </span>
          <span className="flex-1 text-lg font-semibold text-[#f3d28a]">{tier}</span>
          <span className="rounded-full border border-[#c9a15a] bg-[#e2b25a]/20 px-3 py-1 text-[15px] font-semibold text-[#f3d28a]">
            saved ₹{savedRs}
          </span>
          <Icon name="arrow" className="h-5 w-5 text-white/80" />
        </Link>
      </section>

      {/* Quick tiles */}
      <div className="mx-4 mt-3 grid grid-cols-2 gap-3">
        <Link href="/orders" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sand text-brand">
            <Icon name="recycle" className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-[15px] font-semibold">Meals rescued</span>
            <span className="block font-display text-lg font-bold text-forest">{meals}</span>
          </span>
        </Link>
        <Link href="/saved" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sand text-brand">
            <Icon name="heart" className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-[15px] font-semibold">Saved items</span>
            <span className="block font-display text-lg font-bold text-forest">{saved.length}</span>
          </span>
        </Link>
      </div>

      {/* Help banner */}
      <Link href="/help" className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
        <Icon name="help" className="h-6 w-6 text-brand" />
        <span className="flex-1 text-[17px] font-semibold">Order not delivered? Report a problem</span>
        <span className="rounded bg-brand px-2 py-0.5 text-[11px] font-extrabold text-white">NEW</span>
        <Icon name="arrow" className="h-5 w-5 text-muted" />
      </Link>

      {/* Preferences */}
      <section className="mx-4 mt-3 rounded-3xl border border-line bg-white pb-2">
        <SectionTitle>Your preferences</SectionTitle>
        <div className="divide-y divide-line px-4">
          <button onClick={() => setVegMode(!vegMode)} role="switch" aria-checked={vegMode} className="flex w-full items-center gap-4 py-4 text-left">
            <span className="grid h-6 w-6 place-items-center rounded-[5px] border-2 border-green-600">
              <span className="h-2.5 w-2.5 rounded-full bg-green-600" />
            </span>
            <span className="flex-1 text-[17px]">Veg Mode</span>
            <span className="text-[15px] text-muted">{vegMode ? "On" : "Off"}</span>
            <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${vegMode ? "bg-green-600" : "bg-line"}`}>
              <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${vegMode ? "translate-x-5" : ""}`} />
            </span>
          </button>
          <Row
            icon={<Icon name="pin" className="h-6 w-6" />}
            label="Addresses"
            href="/location"
            right={
              <span className="flex items-center gap-1 text-[15px] text-muted">
                <span className="max-w-[7rem] truncate">{addresses.length ? `${addresses.length} saved` : location.label}</span>
                <Icon name="arrow" className="h-5 w-5" />
              </span>
            }
          />
          <Row
            icon={<Icon name="wallet" className="h-6 w-6" />}
            label="Payment methods"
            right={<span className="text-[15px] text-muted">Cash on pickup/delivery</span>}
          />
        </div>
      </section>

      {/* Pickup */}
      <section className="mx-4 mt-3 rounded-3xl border border-line bg-white pb-2">
        <SectionTitle>Food pickup</SectionTitle>
        <div className="divide-y divide-line px-4">
          <Row icon={<Icon name="calendar" className="h-6 w-6" />} label="Your orders" href="/orders" />
          <Row icon={<Icon name="heart" className="h-6 w-6" />} label="Saved items" href="/saved" />
          <Row
            icon={<Icon name="gift" className="h-6 w-6" />}
            label="Your donations"
            href="/donate"
            right={
              <span className="flex items-center gap-1 text-[15px] text-muted">
                {donations.reduce((n, d) => n + d.meals, 0)} meals
                <Icon name="arrow" className="h-5 w-5" />
              </span>
            }
          />
        </div>
      </section>

      {/* Support */}
      <section className="mx-4 mt-3 rounded-3xl border border-line bg-white pb-2">
        <SectionTitle>Support</SectionTitle>
        <div className="divide-y divide-line px-4">
          <Row icon={<Icon name="help" className="h-6 w-6" />} label="Help & Support" href="/help" />
          <Row icon={<Icon name="leaf" className="h-6 w-6" />} label="About Dobara" right={<span className="text-[15px] text-muted">v1.0 · MVP</span>} />
        </div>
      </section>

      <button onClick={logout} className="mx-4 mt-5 block w-[calc(100%-2rem)] rounded-2xl border border-brand py-3.5 text-center text-[17px] font-bold text-brand">
        {remote && !user ? "Log In / Sign Up" : "Log Out"}
      </button>
    </div>
  );
}
