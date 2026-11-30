"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import BowlArt from "@/components/BowlArt";
import { getListing, useStore } from "@/lib/store";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Done />
    </Suspense>
  );
}

// Confetti dashes bursting out from the check, like the reference design.
const BURST = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const near = i % 2 === 0;
  const r = near ? 72 : 96;
  return {
    x: 50 + Math.cos(angle) * r,
    y: 50 + Math.sin(angle) * r,
    rot: (angle * 180) / Math.PI + 90,
    color: ["#f47a1f", "#3d8f4f", "#f4c542", "#1d4a2d"][i % 4],
    long: !near,
  };
});

function Done() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { orders, addToCart } = useStore();
  const [rating, setRating] = useState(0);
  const [ratingOpen, setRatingOpen] = useState(false);
  const o = orders.find((x) => x.id === id);
  const delivered = (o?.mode ?? "pickup") === "delivery";

  const orderAgain = () => {
    if (o) {
      for (const i of o.items) {
        const l = getListing(i.listingId);
        if (l) addToCart(l, i.qty); // capped by what is still available
      }
    }
    router.push("/cart");
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center overflow-hidden text-center">
      <div className="relative mt-24 h-[110px] w-[110px]">
        {BURST.map((b, i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              width: 4,
              height: b.long ? 12 : 8,
              background: b.color,
              transform: `translate(-50%, -50%) rotate(${b.rot}deg)`,
            }}
          />
        ))}
        <div className="absolute inset-0 grid place-items-center rounded-full bg-[#3d8f4f] shadow-lg shadow-[#3d8f4f]/30">
          <svg viewBox="0 0 24 24" className="h-14 w-14 text-white" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.500 4.500 4.500L19 7.500" />
          </svg>
        </div>
      </div>

      <h1 className="mt-14 text-[28px] font-extrabold tracking-tight text-forest">{delivered ? "Order Delivered!" : "Order Collected!"}</h1>
      <p className="mt-1 text-[17px] text-ink/70">Enjoy your meal</p>
      {o && (
        <p className="mt-2 px-8 text-sm font-semibold text-forest">
          You saved ₹{o.savings} and helped rescue {o.items.reduce((n, i) => n + i.qty, 0)} meal(s). 🌱
        </p>
      )}

      <div className="mt-8 w-full space-y-3 px-6 md:max-w-md">
        <button onClick={orderAgain} className="block w-full rounded-full bg-brand py-4 text-[17px] font-bold text-white shadow-[0_6px_16px_rgba(244,122,31,.35)] hover:bg-brand-dark">
          Order Again
        </button>
        <Link href={`/orders/${id}`} className="block w-full rounded-full border-2 border-forest py-3.5 text-[17px] font-bold text-forest">
          View Order Details
        </Link>
        {ratingOpen ? (
          <div className="rounded-2xl bg-white py-3 shadow-sm" role="radiogroup" aria-label="Rate your experience">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onClick={() => setRating(n)}
                className="px-1 text-3xl"
              >
                <span className={n <= rating ? "text-amber-400" : "text-line"}>★</span>
              </button>
            ))}
            {rating > 0 && <p className="mt-1 text-sm font-semibold text-forest">Thanks for the feedback!</p>}
          </div>
        ) : (
          <button onClick={() => setRatingOpen(true)} className="pt-1 text-sm font-semibold text-forest underline underline-offset-4">
            Rate your experience
          </button>
        )}
      </div>

      <BowlArt className="mt-auto h-44 w-full" />
    </div>
  );
}
