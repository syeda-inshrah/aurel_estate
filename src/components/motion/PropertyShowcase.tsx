import Link from "next/link";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import type { Property } from "@/data/properties";
import { formatUsd } from "@/lib/domain/format";
import { RevealWords } from "./RevealWords";

/**
 * All homes in one horizontal row. On wide screens with motion enabled, ScrollMotion pins the
 * section and vertical scrolling moves the row sideways. Otherwise it is a native swipeable row.
 */
export function PropertyShowcase({ properties }: { properties: readonly Property[] }) {
  return (
    <section data-showcase aria-labelledby="showcase-title" className="on-dark overflow-hidden bg-forest text-ivory">
      <div className="flex min-h-[100svh] flex-col justify-center py-16 md:py-12">
        <div className="container-page grid gap-6 md:grid-cols-12 md:items-end">
          <h2 id="showcase-title" data-words className="text-5xl md:col-span-7 md:text-6xl">
            <RevealWords text="The collection, room by room" />
          </h2>
          <p data-reveal className="max-w-md text-ivory/80 md:col-span-4 md:col-start-9">
            Every residence in the demonstration, from Austin to Houston.
          </p>
        </div>

        <div data-showcase-viewport className="showcase-viewport mt-10 md:mt-12">
          <ul data-showcase-track className="flex w-max gap-6 px-[clamp(1.25rem,4vw,3rem)] pb-4 md:gap-10 md:pb-0">
            {properties.map((p) => (
              <li key={p.id} data-showcase-item className="w-[82vw] max-w-[34rem] shrink-0 sm:w-[60vw] md:w-[42vw]">
                <article className="group relative">
                  <div className="relative aspect-[4/3] overflow-hidden bg-forest-soft">
                    <ResponsiveImage
                      src={p.images[0].src}
                      alt={p.images[0].alt}
                      sizes="(min-width: 1280px) 544px, 42vw"
                      mobileSizes="82vw"
                      className="object-cover transition-[scale] duration-[1400ms] ease-[var(--ease-quiet)] group-hover:scale-[1.045] motion-reduce:group-hover:scale-100"
                    />
                  </div>
                  <div className="mt-5 flex items-baseline justify-between gap-6 border-b border-white/15 pb-4">
                    <div>
                      <p className="text-sm text-mist">
                        {p.city}, {p.type}
                      </p>
                      <h3 className="mt-1 text-3xl md:text-[2.1rem]">
                        <Link href={`/properties/${p.slug}`} className="after:absolute after:inset-0">
                          <span className="link-quiet">{p.name}</span>
                        </Link>
                      </h3>
                    </div>
                    <p className="shrink-0 font-display text-2xl text-champagne">{formatUsd(p.priceUsd)}</p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>

        <div className="container-page mt-10 hidden md:block" aria-hidden="true">
          <div className="h-px bg-white/15">
            <div data-showcase-progress className="h-px origin-left bg-champagne" />
          </div>
        </div>
      </div>
    </section>
  );
}
