import { getImageProps } from "next/image";

/**
 * Supplied photography, served by device class (art direction via <picture>):
 * - from 768 px wide: quality 90 at full resolution (desktop/tablet fidelity unchanged)
 * - below 768 px: quality 65, at most 1080 px wide (still more than 2x density on phones)
 * The browser downloads only the one source that matches. The frame is filled
 * (object-cover inside a container that already has the image's own aspect ratio).
 */
const DESKTOP_MEDIA = "(min-width: 768px)";
export const DESKTOP_QUALITY = 90;
export const MOBILE_QUALITY = 65;
const MOBILE_MAX_WIDTH = 1080;

export function ResponsiveImage({
  src,
  alt,
  sizes,
  mobileSizes = "100vw",
  eager = false,
  className = "",
  hidden = false,
  parallax = false,
}: {
  src: string;
  alt: string;
  /** sizes for the desktop source */
  sizes: string;
  /** sizes below 768 px (most layouts are full width there) */
  mobileSizes?: string;
  /** above-the-fold image: load eagerly with high fetch priority */
  eager?: boolean;
  className?: string;
  /** decorative or currently not shown (e.g. inactive gallery slide) */
  hidden?: boolean;
  /** marks the image for ScrollMotion's slow in-frame drift */
  parallax?: boolean;
}) {
  const common = { src, alt, fill: true as const };
  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({ ...common, sizes, quality: DESKTOP_QUALITY });
  const {
    props: { srcSet: mobileSrcSet, sizes: _ignored, ...img },
  } = getImageProps({
    ...common,
    sizes: mobileSizes,
    quality: MOBILE_QUALITY,
    loading: eager ? "eager" : "lazy",
    fetchPriority: eager ? "high" : undefined,
  });
  void _ignored;
  const cappedMobile = (mobileSrcSet ?? "")
    .split(", ")
    .filter((entry) => Number.parseInt(entry.split(" ").pop() ?? "0", 10) <= MOBILE_MAX_WIDTH)
    .join(", ");

  return (
    <picture>
      <source media={DESKTOP_MEDIA} srcSet={desktopSrcSet} sizes={sizes} />
      <img {...img} alt={alt} srcSet={cappedMobile} sizes={mobileSizes} className={className} aria-hidden={hidden || undefined} data-parallax={parallax || undefined} />
    </picture>
  );
}
