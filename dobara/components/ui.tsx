"use client";

import Link from "next/link";
import { Icon } from "./Icons";

/** Standard phone-screen header: back arrow, centered title, optional right action. */
export function ScreenHeader({
  title,
  back = "/home",
  right,
  dark = false,
  subtitle,
  center = false,
}: {
  title: string;
  back?: string | null;
  right?: React.ReactNode;
  dark?: boolean;
  subtitle?: string;
  /** Centre the title between the back arrow and the right action, like the Cart and Track screens. */
  center?: boolean;
}) {
  return (
    <header className={`flex items-center gap-3 px-4 pb-3 pt-5 ${dark ? "text-white" : "text-ink"}`}>
      {back ? (
        <Link
          href={back}
          aria-label="Back"
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${dark ? "bg-white/15" : center ? "" : "bg-white border border-line"}`}
        >
          <Icon name="arrow" className="h-5 w-5 rotate-180" />
        </Link>
      ) : center ? (
        <span className="w-9 shrink-0" />
      ) : null}
      <div className={`min-w-0 flex-1 ${center ? "text-center" : ""}`}>
        <h1 className={`font-display truncate font-bold leading-tight ${center ? "text-lg" : "text-xl"}`}>{title}</h1>
        {subtitle && <p className={`text-xs ${dark ? "text-white/70" : "text-muted"}`}>{subtitle}</p>}
      </div>
      <div className="flex min-w-9 justify-end">{right}</div>
    </header>
  );
}

export function EmptyState({ text, cta, href }: { text: string; cta: string; href: string }) {
  return (
    <div className="mx-4 mt-6 rounded-2xl border border-line bg-white p-8 text-center">
      <p className="text-sm text-muted">{text}</p>
      <Link href={href} className="mt-4 inline-block rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white">
        {cta}
      </Link>
    </div>
  );
}
