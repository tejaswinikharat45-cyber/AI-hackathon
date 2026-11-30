"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/Icons";
import { ScreenHeader } from "@/components/ui";
import { CATEGORY_META } from "@/lib/data";

const TINTS = ["bg-forest-soft", "bg-peach", "bg-[#f7dcdc]", "bg-[#fbe9b8]", "bg-[#e3e9f7]"];

export default function Categories() {
  const [q, setQ] = useState("");
  const items = CATEGORY_META.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="pb-28">
      <ScreenHeader title="All Categories" back="/home" subtitle={`${CATEGORY_META.length} to explore`} />
      <label className="mx-4 flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3">
        <Icon name="search" className="h-4 w-4 text-muted" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search categories..."
          aria-label="Search categories"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
        />
      </label>

      {items.length === 0 ? (
        <p className="mx-4 mt-6 rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted">No category matches that.</p>
      ) : (
        <div className="mt-4 grid grid-cols-4 gap-x-2 gap-y-4 px-4 md:grid-cols-6 lg:grid-cols-8">
          {items.map((c, i) => (
            <Link key={c.name} href={`/browse?cat=${encodeURIComponent(c.name)}`} className="flex flex-col items-center gap-1.5">
              <span className={`grid h-16 w-16 place-items-center rounded-full text-3xl ${TINTS[i % TINTS.length]}`}>{c.emoji}</span>
              <span className="text-center text-[11px] font-semibold leading-tight">{c.name}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
