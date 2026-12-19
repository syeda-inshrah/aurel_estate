import { BrandLogo } from "./BrandLogo";

/**
 * Compact brand lockup for the forest navigation bars: the supplied gold "A"
 * mark beside the name set in type. The full logo (green lettering) is used
 * only on ivory surfaces; see BrandLogo.
 */
export function Wordmark({ tone = "light", priority = false }: { tone?: "light" | "dark"; priority?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <BrandLogo variant="mark" height={34} priority={priority} decorative />
      <span className={`font-display text-[1.45rem] leading-none tracking-[0.18em] ${tone === "light" ? "text-ivory" : "text-forest"}`}>
        AUREL<span className="sr-only"> </span>
        <span className={`ml-2 text-[0.95rem] tracking-[0.32em] ${tone === "light" ? "text-champagne" : "text-bronze"}`}>ESTATES</span>
      </span>
    </span>
  );
}
