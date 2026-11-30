export default function Logo({ className = "text-3xl", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`font-display font-bold tracking-tight ${light ? "text-white" : "text-forest"} ${className}`}>
      dobara
      <svg
        className={`ml-0.5 inline h-[0.5em] w-[0.5em] -translate-y-[0.6em] ${light ? "text-[#ffd23f]" : "text-brand"}`}
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <path d="M2 9 L5 6" />
        <path d="M5 3 L9 6" />
        <path d="M8 1 L11 1.500" />
      </svg>
    </span>
  );
}
