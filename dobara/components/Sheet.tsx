"use client";

import { useEffect } from "react";
import { Icon } from "./Icons";

/** Bottom sheet inside the phone frame, with a floating close button above it. */
export default function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-black/55" />
      <div className="relative mt-auto flex w-full max-w-[430px] flex-col sm:max-w-[560px] lg:my-auto">
        <button
          onClick={onClose}
          aria-label="Close"
          className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-ink text-white shadow-lg"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
        <div className="max-h-[78vh] overflow-y-auto rounded-t-3xl bg-white px-5 pb-8 pt-6">
          <h2 className="font-display text-xl font-bold">{title}</h2>
          {children}
        </div>
      </div>
    </div>
  );
}
