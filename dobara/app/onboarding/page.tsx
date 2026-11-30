"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import BagArt from "@/components/BagArt";
import FoodArt from "@/components/FoodArt";

const SLIDES = [
  {
    title: "Too good to waste!",
    text: "Discover surplus food from restaurants and bakeries near you.",
    art: <BagArt className="h-60 w-60" />,
  },
  {
    title: "Grab it before it's gone",
    text: "Reserve in a few taps and collect it from the kitchen in the evening pickup window.",
    art: <FoodArt kind="thali" className="h-60 w-72" />,
  },
  {
    title: "Good for you, good for the planet",
    text: "Save money, support local kitchens and help NGOs fight food waste.",
    art: <BagArt smile className="h-60 w-60" />,
  },
];

export default function Onboarding() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;

  const finish = () => {
    try {
      localStorage.setItem("dobara:onboarded", "1");
    } catch {}
    router.replace("/home");
  };

  const s = SLIDES[i];
  return (
    <div className="flex min-h-screen flex-col px-6 pb-8 pt-12">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative grid place-items-center">
          <div className="absolute h-64 w-64 rounded-full bg-[#fde8c8]" />
          <div className="relative">{s.art}</div>
        </div>
        <h1 className="font-display mt-8 text-3xl font-bold">{s.title}</h1>
        <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-ink/75">{s.text}</p>
        <div className="mt-6 flex gap-2" role="tablist" aria-label="Onboarding progress">
          {SLIDES.map((_, n) => (
            <span key={n} className={`h-2 rounded-full transition-all ${n === i ? "w-6 bg-brand" : "w-2 bg-brand/30"}`} />
          ))}
        </div>
      </div>

      <button
        onClick={() => (last ? finish() : setI(i + 1))}
        className="w-full rounded-xl bg-forest py-4 text-base font-bold text-white transition-colors hover:bg-forest/90"
      >
        {last ? "Get Started" : "Next"}
      </button>
      <button onClick={finish} className="mt-4 text-center text-sm font-semibold text-ink">
        {last ? " " : "Skip"}
      </button>
    </div>
  );
}
