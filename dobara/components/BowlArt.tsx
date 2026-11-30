/** Bowl of food on a green hill, used on the "Order Delivered!" screen. */
export default function BowlArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 390 190" className={className} preserveAspectRatio="xMidYMax slice" aria-hidden>
      {/* soft peach hill */}
      <path d="M0 120 C 80 70, 150 90, 220 60 S 340 40, 390 70 V190 H0Z" fill="#fbe6c8" />
      {/* green hills */}
      <path d="M0 150 C 70 120, 140 150, 215 135 S 340 120, 390 140 V190 H0Z" fill="#9dc080" />
      <path d="M0 170 C 90 150, 170 175, 250 160 S 350 150, 390 165 V190 H0Z" fill="#3f6f3c" />
      {/* leaves */}
      <path d="M70 160 C 55 120, 80 100, 112 108 C 108 138, 92 156, 70 160Z" fill="#4f8a49" />
      <path d="M96 168 C 92 138, 116 122, 140 128 C 138 152, 122 166, 96 168Z" fill="#2f6a34" />
      <path d="M322 160 C 340 122, 316 102, 284 110 C 288 140, 304 156, 322 160Z" fill="#4f8a49" />
      <path d="M296 168 C 300 140, 276 124, 252 130 C 254 154, 270 166, 296 168Z" fill="#2f6a34" />
      {/* bowl */}
      <path d="M118 120 H272 C 272 160, 240 180, 195 180 C 150 180, 118 160, 118 120Z" fill="#1d4a2d" />
      <ellipse cx="195" cy="120" rx="77" ry="14" fill="#2c6a40" />
      {/* food */}
      <g>
        <ellipse cx="195" cy="116" rx="70" ry="22" fill="#e9a33b" />
        <circle cx="160" cy="108" r="10" fill="#d9532b" />
        <circle cx="188" cy="100" r="9" fill="#f4c542" />
        <circle cx="218" cy="106" r="11" fill="#c2411f" />
        <circle cx="240" cy="114" r="8" fill="#6aa84f" />
        <circle cx="205" cy="116" r="9" fill="#f2d28b" />
        <circle cx="175" cy="120" r="7" fill="#6aa84f" />
        <circle cx="228" cy="124" r="6" fill="#f4c542" />
      </g>
    </svg>
  );
}
