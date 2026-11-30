"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Stylised (not real) map for the delivery tracking mock-up.
 * `phase` says where the rider is; the rider glides along the road paths.
 */
export type MapPhase = "idle" | "approach" | "atRestaurant" | "route" | "done";

export interface MapEta {
  kind: "restaurant" | "you";
  min: number;
}

const RESTAURANT = { x: 100, y: 60 };
const CUSTOMER = { x: 255, y: 190 };
// Rider arrives from the bottom-left, then drives the road route to the customer.
const APPROACH_D = "M30 190 L30 125 L30 60 L100 60";
const ROUTE_D = "M100 60 L180 60 L180 125 L255 125 L255 190";

const APPROACH_MS = 8000;
const APPROACH_END = 0.92;
const ROUTE_MS = 15000;
const ROUTE_END = 0.9;
const FINISH_MS = 1200;

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 2);

export default function DeliveryMap({
  phase,
  since,
  vendor,
  restaurantArea,
  youLabel,
  onEta,
}: {
  phase: MapPhase;
  since?: number; // when this phase began, so a reload resumes mid-way
  vendor: string;
  restaurantArea: string;
  youLabel: string;
  onEta?: (eta: MapEta | null) => void;
}) {
  const approachRef = useRef<SVGPathElement>(null);
  const routeRef = useRef<SVGPathElement>(null);
  const [rider, setRider] = useState<{ x: number; y: number } | null>(null);
  const [lines, setLines] = useState({ approach: 0, route: 0 });
  const lastEta = useRef("");

  useEffect(() => {
    const approach = approachRef.current;
    const route = routeRef.current;
    if (!approach || !route) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const place = (path: SVGPathElement, p: number) => {
      const pt = path.getPointAtLength(path.getTotalLength() * p);
      setRider({ x: pt.x, y: pt.y });
    };
    const emit = (eta: MapEta | null) => {
      const key = eta ? `${eta.kind}:${eta.min}` : "";
      if (key !== lastEta.current) {
        lastEta.current = key;
        onEta?.(eta);
      }
    };

    // Static phases
    if (phase === "idle") {
      queueMicrotask(() => {
        setRider(null);
        setLines({ approach: 0, route: 0 });
        emit(null);
      });
      return;
    }
    if (phase === "atRestaurant") {
      queueMicrotask(() => {
        place(approach, 1);
        setLines({ approach: 1, route: 0 });
        emit(null);
      });
      return;
    }

    // Animated phases
    const cfg =
      phase === "approach"
        ? { path: approach, ms: APPROACH_MS, to: APPROACH_END, from: 0, key: "approach" as const }
        : phase === "route"
          ? { path: route, ms: ROUTE_MS, to: ROUTE_END, from: 0, key: "route" as const }
          : { path: route, ms: FINISH_MS, to: 1, from: ROUTE_END, key: "route" as const };

    const alreadyElapsed = phase === "done" ? 0 : Math.max(0, since ? Date.now() - since : 0);
    const start = performance.now() - alreadyElapsed;
    let raf = 0;

    const frame = (now: number) => {
      const t = reduced ? 1 : (now - start) / cfg.ms;
      const p = cfg.from + (cfg.to - cfg.from) * ease(t);
      place(cfg.path, p);
      setLines((l) => ({ ...l, [cfg.key]: p, ...(cfg.key === "route" ? { approach: 1 } : {}) }));

      if (phase === "approach") emit({ kind: "restaurant", min: Math.max(1, Math.ceil((1 - p / APPROACH_END) * 4)) });
      else if (phase === "route") emit({ kind: "you", min: Math.max(1, Math.ceil((1 - p / ROUTE_END) * 12)) });
      else emit(null);

      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, since, onEta]);

  const roadsH = [60, 125, 190];
  const roadsV = [30, 100, 180, 255, 320];
  const xs = [0, 30, 100, 180, 255, 320, 360];
  const ys = [0, 60, 125, 190, 250];
  const parks = new Set(["2-2", "4-0"]);

  const label = (text: string, max = 14) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

  return (
    <svg
      viewBox="0 0 360 250"
      preserveAspectRatio="xMidYMid slice"
      className="block h-full w-full"
      role="img"
      aria-label={`Map: delivery from ${vendor} to ${youLabel}`}
    >
      <rect width="360" height="250" fill="#ebe9e2" />

      {/* city blocks and parks */}
      {ys.slice(0, -1).map((y, r) =>
        xs.slice(0, -1).map((x, c) => (
          <rect
            key={`${r}-${c}`}
            x={x + 6}
            y={y + 6}
            width={xs[c + 1] - x - 12}
            height={ys[r + 1] - y - 12}
            rx="6"
            fill={parks.has(`${c}-${r}`) ? "#d6e5c4" : (r + c) % 2 ? "#f3f1ea" : "#eeece4"}
          />
        )),
      )}

      {/* river */}
      <path d="M-10 238 C 90 214, 170 250, 260 226 S 350 214, 380 222" fill="none" stroke="#d2e2ec" strokeWidth="18" strokeLinecap="round" />

      {/* roads: underlay then white */}
      {[...roadsH.map((y) => `M0 ${y} H360`), ...roadsV.map((x) => `M${x} 0 V250`)].map((d, i) => (
        <path key={`u${i}`} d={d} stroke="#dedbd1" strokeWidth="13" fill="none" />
      ))}
      {[...roadsH.map((y) => `M0 ${y} H360`), ...roadsV.map((x) => `M${x} 0 V250`)].map((d, i) => (
        <path key={`r${i}`} d={d} stroke="#ffffff" strokeWidth="10" fill="none" />
      ))}

      <text x="190" y="104" fontSize="9" fill="#a39274" textAnchor="middle" fontWeight="600">
        {label(restaurantArea, 18)}
      </text>
      <text x="288" y="228" fontSize="9" fill="#a39274" textAnchor="middle" fontWeight="600">
        Your area
      </text>

      {/* route to the customer: dark green line, the part already travelled fades out */}
      <path ref={routeRef} d={ROUTE_D} fill="none" stroke="#1d4a2d" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d={ROUTE_D} pathLength={1} fill="none" stroke="#bfd0c3" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${lines.route} 2`} />

      {/* approach path to the restaurant */}
      <path ref={approachRef} d={APPROACH_D} fill="none" stroke="#1d4a2d" strokeWidth="3.5" strokeDasharray="1 7" strokeLinecap="round" strokeLinejoin="round" />
      <path d={APPROACH_D} pathLength={1} fill="none" stroke="#bfd0c3" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${lines.approach} 2`} />

      {/* restaurant */}
      <g transform={`translate(${RESTAURANT.x} ${RESTAURANT.y})`}>
        <circle r="15" fill="#f26b1d" stroke="#fff" strokeWidth="3" />
        <text textAnchor="middle" dominantBaseline="central" fontSize="14">
          🍽️
        </text>
        <g transform="translate(0 -26)">
          <rect x="-40" y="-9" width="80" height="18" rx="9" fill="#1f1d17" />
          <text textAnchor="middle" dominantBaseline="central" fontSize="9" fill="#fff" fontWeight="700">
            {label(vendor, 15)}
          </text>
        </g>
      </g>

      {/* customer */}
      <g transform={`translate(${CUSTOMER.x} ${CUSTOMER.y})`}>
        <circle r="15" fill="#1d4a2d" stroke="#fff" strokeWidth="3" />
        <path d="M-7 1.500 0 -5.500 7 1.500 V7 H2.500 V2.500 H-2.500 V7 H-7Z" fill="#fff" />

        <g transform="translate(0 -26)">
          <rect x="-24" y="-9" width="48" height="18" rx="9" fill="#1d4a2d" />
          <text textAnchor="middle" dominantBaseline="central" fontSize="9" fill="#fff" fontWeight="700">
            {label(youLabel, 9)}
          </text>
        </g>
      </g>

      {/* rider */}
      {rider && (
        <g transform={`translate(${rider.x} ${rider.y})`}>
          {phase === "atRestaurant" && <circle r="20" fill="#f26b1d" opacity="0.25" className="animate-ping" />}
          <circle r="14" fill="#fff" stroke="#f26b1d" strokeWidth="3" />
          <text textAnchor="middle" dominantBaseline="central" fontSize="15">
            🛵
          </text>
        </g>
      )}
    </svg>
  );
}
