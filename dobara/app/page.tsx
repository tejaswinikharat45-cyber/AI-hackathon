"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

const REDUCED_MOTION_MS = 2000;
const SAFETY_MS = 6500; // in case the animation-end event is missed (e.g. it finished before hydration)

/**
 * ~5 second animated intro, then straight to the Home screen.
 * The redirect fires when the CSS fade-out finishes, so it stays in sync with the animation
 * (which starts at first paint, before the page hydrates).
 */
export default function Splash() {
  const router = useRouter();
  const done = useRef(false);

  const go = useCallback(() => {
    if (done.current) return;
    done.current = true;
    router.replace("/home");
  }, [router]);

  useEffect(() => {
    // Next keeps this page mounted (hidden) after leaving it, so this effect re-runs every time the
    // intro is shown again, e.g. via the back arrow on Home. Re-arm the redirect each time.
    done.current = false;
    router.prefetch("/home"); // load Home while the intro plays so the switch is instant
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(go, reduced ? REDUCED_MOTION_MS : SAFETY_MS);
    return () => clearTimeout(t);
  }, [go, router]);

  return (
    <div
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === "splash-out") go();
      }}
      className="splash-screen fixed inset-0 z-[60] flex flex-col items-center overflow-hidden bg-gradient-to-b from-[#fdf3e3] via-[#fbe8d0] to-[#f7dcba]"
    >
      <div className="relative z-10 flex flex-col items-center pt-[22vh]">
        <div className="splash-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/dobara-logo.png" alt="Dobara" width={1000} height={246} className="h-auto w-[270px] max-w-[72vw] md:w-[360px]" />
        </div>
        <p className="splash-tagline mt-4 text-lg font-medium text-forest">Good Food. Again.</p>
      </div>

      {/* Delivery scene: hills, road and a scooter that rides in */}
      <svg
        viewBox="0 0 390 330"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-[52vh] w-full"
        aria-hidden
      >
        <g className="splash-hills">
          {/* far peach hills and skyline */}
          <path d="M150 190 C 210 120, 250 150, 290 110 S 360 90, 390 120 V330 H150Z" fill="#f8dfc2" />
          <g fill="#f1d3ae">
            <rect x="36" y="150" width="26" height="80" rx="2" />
            <rect x="68" y="120" width="22" height="110" rx="2" />
            <rect x="96" y="140" width="30" height="90" rx="2" />
            <rect x="132" y="165" width="24" height="65" rx="2" />
          </g>
          {/* green hills */}
          <path d="M0 215 C 70 170, 140 215, 230 195 S 350 165, 390 190 V330 H0Z" fill="#a9c78a" />
          <path d="M0 245 C 90 215, 180 250, 270 232 S 360 215, 390 232 V330 H0Z" fill="#6f9d5a" />
          <path d="M0 285 C 100 255, 200 290, 300 272 S 370 262, 390 272 V330 H0Z" fill="#2f5d33" />
          {/* road */}
          <path d="M-10 262 C 90 238, 200 280, 400 240 L400 262 C 200 304, 90 262, -10 288Z" fill="#8db26e" />
          <path d="M-10 275 C 90 250, 200 292, 400 251" fill="none" stroke="#e9f1d9" strokeWidth="2" strokeDasharray="10 12" />
          {/* trees */}
          <g>
            <rect x="26" y="205" width="5" height="26" fill="#4d7a45" />
            <ellipse cx="28" cy="196" rx="15" ry="22" fill="#4f8a49" />
            <rect x="62" y="215" width="4" height="20" fill="#4d7a45" />
            <ellipse cx="64" cy="208" rx="11" ry="16" fill="#3d7a3f" />
            <rect x="338" y="198" width="5" height="28" fill="#4d7a45" />
            <ellipse cx="340" cy="188" rx="16" ry="24" fill="#4f8a49" />
            <rect x="366" y="210" width="4" height="20" fill="#4d7a45" />
            <ellipse cx="368" cy="202" rx="11" ry="17" fill="#3d7a3f" />
          </g>
        </g>

        {/* scooter + rider */}
        <g className="splash-scooter">
          <g transform="translate(130 188)">
            {/* delivery box */}
            <rect x="2" y="22" width="52" height="46" rx="6" fill="#f47a1f" />
            <rect x="2" y="22" width="52" height="8" rx="4" fill="#d9640f" />
            <text x="28" y="56" textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff" fontFamily="sans-serif">
              D
            </text>
            {/* rider */}
            <circle cx="72" cy="2" r="13" fill="#2f6a34" />
            <rect x="66" y="3" width="14" height="6" rx="3" fill="#f2c7a3" />
            <path d="M58 24 C 58 14, 84 12, 90 24 L96 54 L66 58Z" fill="#3c7f43" />
            <path d="M88 32 L112 42" stroke="#3c7f43" strokeWidth="8" strokeLinecap="round" />
            <path d="M68 56 L84 70 L82 88" stroke="#264d2c" strokeWidth="9" strokeLinecap="round" fill="none" />
            {/* scooter body */}
            <path d="M44 74 H112 C 126 74, 132 62, 132 50 L124 48 C 122 62, 112 66, 100 66 H52Z" fill="#f47a1f" />
            <path d="M118 36 L124 62" stroke="#d9640f" strokeWidth="5" strokeLinecap="round" />
            <path d="M112 34 H128" stroke="#2b2b2b" strokeWidth="5" strokeLinecap="round" />
            <rect x="40" y="62" width="40" height="8" rx="4" fill="#2b2b2b" />
            {/* wheels */}
            <g>
              <circle cx="52" cy="96" r="15" fill="#2b2b2b" />
              <g className="splash-wheel">
                <circle cx="52" cy="96" r="7" fill="#f47a1f" />
                <path d="M52 90 V102 M46 96 H58" stroke="#fff" strokeWidth="1.600" />
              </g>
              <circle cx="122" cy="96" r="15" fill="#2b2b2b" />
              <g className="splash-wheel">
                <circle cx="122" cy="96" r="7" fill="#f47a1f" />
                <path d="M122 90 V102 M116 96 H128" stroke="#fff" strokeWidth="1.600" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
