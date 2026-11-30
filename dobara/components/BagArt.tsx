/** Rescue-bag illustration used on onboarding and the order-collected screen. */
export default function BagArt({ className = "", smile = false }: { className?: string; smile?: boolean }) {
  return (
    <svg viewBox="0 0 220 220" className={className} aria-hidden>
      <ellipse cx="110" cy="204" rx="62" ry="8" fill="#000" opacity=".08" />
      {/* leaves */}
      <path d="M96 62c-14-22-8-42 6-52 14 14 14 38-6 52z" fill="#3d8f4f" />
      <path d="M120 60c4-24 22-34 38-32-2 18-14 34-38 32z" fill="#2f7a42" />
      <path d="M104 60c-2-14 4-30 14-38 6 14 2 30-14 38z" fill="#58b36a" />
      {/* handles */}
      <path d="M80 92c0-34 12-42 30-42s30 8 30 42" fill="none" stroke="#a86a2e" strokeWidth="7" strokeLinecap="round" />
      {/* bag */}
      <path d="M52 90h116l12 100a8 8 0 0 1-8 9H48a8 8 0 0 1-8-9z" fill="#e8a45c" />
      <path d="M52 90h116l3 24H49z" fill="#f0b673" />
      <path d="M45 150h130l5 40a8 8 0 0 1-8 9H48a8 8 0 0 1-8-9z" fill="#f2b45a" opacity=".6" />
      {smile ? (
        <g>
          <circle cx="110" cy="146" r="22" fill="#fff6e6" />
          <circle cx="102" cy="141" r="2.600" fill="#6b3d17" />
          <circle cx="118" cy="141" r="2.600" fill="#6b3d17" />
          <path d="M101 150q9 9 18 0" fill="none" stroke="#6b3d17" strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <g fill="none" stroke="#2f7a42" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M96 140l8-14 8 14" />
          <path d="M126 144l-8 12H96" />
          <path d="M94 156l-4-8" />
          <circle cx="110" cy="146" r="26" stroke="#fff6e6" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}
