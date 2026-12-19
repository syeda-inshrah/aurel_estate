import { ResponsiveImage } from "./ResponsiveImage";
import Link from "next/link";
import type { Property } from "@/data/properties";
import { formatUsd } from "@/lib/domain/format";
import { PropertyFacts } from "./PropertyFacts";

export function DemoTag({ className = "" }: { className?: string }) {
  return <span className={`inline-block bg-ivory/95 px-2.5 py-1 text-[0.75rem] font-semibold text-forest ${className}`}>Demo listing</span>;
}

export function PropertyCard({
  property,
  size = "regular",
  priority = false,
  headingLevel = 3,
  parallax = false,
}: {
  property: Property;
  size?: "regular" | "large";
  priority?: boolean;
  headingLevel?: 2 | 3;
  /** let the photo drift slowly inside its frame while scrolling (used on the large card) */
  parallax?: boolean;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const image = property.images[0];
  return (
    <article
      className={`group relative flex flex-col has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-bronze ${
        size === "large" ? "lg:grid lg:grid-cols-12 lg:gap-x-10" : ""
      }`}
    >
      {/* Supplied images are 4:3 (1448×1086); every frame keeps that ratio. */}
      <div data-parallax-frame className={`relative aspect-[4/3] overflow-hidden bg-ivory-deep ${size === "large" ? "lg:col-span-8" : ""}`}>
        <ResponsiveImage
          src={image.src}
          alt={image.alt}
          eager={priority}
          sizes={size === "large" ? "(min-width: 1280px) 820px, (min-width: 1024px) 64vw, 100vw" : "(min-width: 1024px) 33vw, 50vw"}
          mobileSizes={size === "large" ? "100vw" : "(min-width: 640px) 50vw, 100vw"}
          className="object-cover transition-[scale] duration-[1400ms] ease-[var(--ease-quiet)] group-hover:scale-[1.045] motion-reduce:group-hover:scale-100"
          parallax={parallax}
        />
        <DemoTag className="absolute left-3 top-3" />
      </div>
      <div className={`flex flex-1 flex-col pt-5 ${size === "large" ? "lg:col-span-4 lg:justify-end lg:pt-0" : ""}`}>
        <p className="text-sm text-stone">
          {property.city}, {property.type}
        </p>
        <H className={`mt-1 ${size === "large" ? "text-4xl md:text-[2.75rem]" : "text-3xl"}`}>
          <Link href={`/properties/${property.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <span className="link-quiet">{property.name}</span>
          </Link>
        </H>
        {size === "large" && <p className="mt-3 max-w-prose text-stone">{property.summary}</p>}
        <div className={`mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-line pt-4 ${size === "large" ? "lg:mt-8 lg:flex-col lg:items-start" : ""}`}>
          <p className="text-lg font-semibold text-forest">
            {formatUsd(property.priceUsd)} <span className="text-sm font-normal text-stone">USD, illustrative</span>
          </p>
          <PropertyFacts bedrooms={property.bedrooms} bathrooms={property.bathrooms} areaSqft={property.areaSqft} />
        </div>
      </div>
    </article>
  );
}
