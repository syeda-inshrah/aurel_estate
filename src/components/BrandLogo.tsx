import Image from "next/image";
import { LOGO } from "@/data/properties";

/*
 * The original Aurel Estates logo (public/images/brand/aurel-logo.png, 1254×1254,
 * transparent). The file is always served unaltered; CSS only frames a region of it.
 * Regions measured from the artwork's opaque pixels:
 *   full lockup  x 104–1145, y 194–1078  (gold "A" mark + forest "AUREL ESTATES")
 *   mark only    x 340–901,  y 194–678   (gold "A" mark)
 */
const REGIONS = {
  full: { x: 104, y: 194, w: 1042, h: 885 },
  mark: { x: 340, y: 194, w: 562, h: 485 },
} as const;

/**
 * - variant "full": the complete logo. Its lettering is forest green, so (per
 *   IMAGE_ASSETS.md) it must sit on an ivory or light surface.
 * - variant "mark": the gold "A" mark alone, legible on forest as well as ivory.
 */
export function BrandLogo({
  height,
  variant = "full",
  priority = false,
  decorative = false,
}: {
  height: number;
  variant?: keyof typeof REGIONS;
  priority?: boolean;
  decorative?: boolean;
}) {
  const r = REGIONS[variant];
  const k = height / r.h; // rendered px per source px
  const width = Math.round(r.w * k);
  const imgW = Math.round(LOGO.width * k);
  return (
    <span className="relative block shrink-0 overflow-hidden" style={{ width, height }}>
      <Image
        src={LOGO.src}
        alt={decorative ? "" : LOGO.alt}
        width={imgW}
        height={imgW}
        priority={priority}
        quality={90}
        sizes={`${imgW}px`}
        className="absolute max-w-none"
        style={{ left: Math.round(-r.x * k), top: Math.round(-r.y * k), width: imgW, height: imgW }}
      />
    </span>
  );
}
