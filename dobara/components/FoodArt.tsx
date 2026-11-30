import type { ArtKind } from "@/lib/data";

/** Real photo when `kind` is `img:/path`; otherwise a flat illustration or emoji placeholder. */
export default function FoodArt({ kind, className = "", eager = false }: { kind: ArtKind; className?: string; eager?: boolean }) {
  if (kind.startsWith("img:")) {
    // Photos fill the frame edge to edge, so drop the padding/scale tweaks meant for the drawings.
    const photoClass = className
      .split(/\s+/)
      .filter((c) => c && !/^p[xytblr]?-[\d.]+$/.test(c) && !/^scale-\d+$/.test(c))
      .join(" ");
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={kind.slice(4)} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className={`${photoClass} object-cover object-[50%_65%]`} />
    );
  }
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden>
      <ellipse cx="100" cy="140" rx="62" ry="7" fill="#000" opacity=".1" />
      {kind.startsWith("emoji:") && (
        <text x="100" y="84" fontSize="92" textAnchor="middle" dominantBaseline="central">
          {kind.slice(6)}
        </text>
      )}
      {kind === "brownie" && (
        <g>
          <path d="M45 98 L155 98 L140 134 L60 134 Z" fill="#d9b48a" />
          <path d="M60 134 L140 134 L137 140 L63 140 Z" fill="#c29a6c" />
          <path d="M55 86 L100 74 L100 112 L55 124 Z" fill="#3e1f14" />
          <path d="M55 86 L100 74 L130 82 L85 95 Z" fill="#5a2d1c" />
          <path d="M100 74 L145 86 L145 122 L100 112 Z" fill="#2f170f" />
          <path d="M85 95 L130 82 L145 86 L100 100 Z" fill="#4a2517" />
          <path d="M80 112 L125 100 L125 136 L80 148 Z" fill="#3e1f14" transform="translate(-6 -12)" />
          <circle cx="75" cy="94" r="2.5" fill="#f3d9b9" />
          <circle cx="112" cy="88" r="2.5" fill="#f3d9b9" />
          <circle cx="98" cy="110" r="2.5" fill="#f3d9b9" />
        </g>
      )}
      {kind === "burger" && (
        <g>
          <path d="M142 70 h12 v34 h-12z M156 62 h12 v42 h-12z M170 74 h12 v30 h-12z" fill="#f2b543" transform="translate(-4 -4)" />
          <path d="M150 90 h34 l-4 36 h-26z" fill="#d9381e" />
          <path d="M40 72 Q100 28 150 72 Z" fill="#e8a05a" />
          <circle cx="80" cy="56" r="2" fill="#fff3d9" />
          <circle cx="104" cy="48" r="2" fill="#fff3d9" />
          <circle cx="124" cy="60" r="2" fill="#fff3d9" />
          <rect x="40" y="72" width="110" height="8" rx="4" fill="#5dbb87" />
          <rect x="40" y="80" width="110" height="7" rx="3.5" fill="#d9381e" />
          <path d="M40 87 h110 l-14 14 -16 -10 -16 10 -16 -10 -16 10 -16 -10z" fill="#f6c723" />
          <rect x="44" y="96" width="102" height="14" rx="7" fill="#4a2a1d" />
          <path d="M42 110 h106 q0 20 -20 20 h-66 q-20 0 -20 -20z" fill="#e8a05a" />
        </g>
      )}
      {kind === "dosa" && (
        <g>
          <ellipse cx="100" cy="100" rx="82" ry="38" fill="#2f8a47" />
          <path d="M30 96 L140 62 Q158 60 156 74 L52 108 Q34 108 30 96Z" fill="#e8a43a" />
          <path d="M140 62 Q158 60 156 74 L150 76 Q148 64 140 62Z" fill="#b9741f" />
          <circle cx="146" cy="68" r="7" fill="#f6c723" />
          <ellipse cx="62" cy="116" rx="22" ry="14" fill="#fff" />
          <ellipse cx="92" cy="120" rx="22" ry="14" fill="#fff" />
          <circle cx="146" cy="108" r="13" fill="#fff" />
          <circle cx="146" cy="108" r="9" fill="#e0502a" />
          <circle cx="170" cy="86" r="6" fill="#fff" />
        </g>
      )}
      {kind === "bakery" && (
        <g>
          <path d="M44 86 Q100 40 156 86 L150 128 Q100 144 50 128Z" fill="#d79a4a" />
          <path d="M66 88 Q100 66 134 88" stroke="#f3c47a" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M60 104 Q100 84 140 104" stroke="#f3c47a" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M60 138 Q100 124 140 138 L136 144 H64Z" fill="#b97c32" />
          <circle cx="152" cy="76" r="16" fill="#f4cfa0" />
          <circle cx="152" cy="76" r="8" fill="#e98b9c" />
        </g>
      )}
      {kind === "thali" && (
        <g>
          <ellipse cx="100" cy="92" rx="84" ry="46" fill="#c9c3bd" />
          <ellipse cx="100" cy="90" rx="76" ry="40" fill="#e9e5e0" />
          <circle cx="62" cy="82" r="18" fill="#e5a431" />
          <circle cx="104" cy="70" r="16" fill="#4c9a56" />
          <circle cx="140" cy="88" r="17" fill="#d9532b" />
          <ellipse cx="96" cy="108" rx="24" ry="12" fill="#fff" />
          <circle cx="62" cy="108" r="11" fill="#f1c76b" />
          <circle cx="62" cy="82" r="10" fill="#f3b94e" opacity=".7" />
        </g>
      )}
      {kind === "pizza" && (
        <g>
          <path d="M100 136 L36 52 Q100 22 164 52 Z" fill="#f3c26b" />
          <path d="M36 52 Q100 22 164 52 L160 60 Q100 34 40 60Z" fill="#d79a4a" />
          <path d="M52 62 Q100 42 148 62 L100 128Z" fill="#e65a3b" opacity=".85" />
          <circle cx="86" cy="70" r="7" fill="#fff7e6" />
          <circle cx="116" cy="76" r="7" fill="#fff7e6" />
          <circle cx="100" cy="98" r="7" fill="#fff7e6" />
          <circle cx="90" cy="84" r="3" fill="#3f8f4a" />
          <circle cx="112" cy="94" r="3" fill="#3f8f4a" />
        </g>
      )}
    </svg>
  );
}
