import type { Metadata } from "next";
import Link from "next/link";
import { PropertyCard } from "@/components/PropertyCard";
import { PropertyFilters } from "@/components/PropertyFilters";
import { PROPERTIES } from "@/data/properties";
import { applyFilters, isDefaultFilters, parseFilters } from "@/lib/domain/filters";
import { formatUsd } from "@/lib/domain/format";

const prices = PROPERTIES.map((p) => p.priceUsd);
const beds = PROPERTIES.map((p) => p.bedrooms);

export const metadata: Metadata = {
  title: "Properties",
  description: "Six fictional Texas homes. Filter by city, budget, bedrooms and type.",
};

export default async function PropertiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseFilters(await searchParams);
  const results = applyFilters(PROPERTIES, filters);
  const filtered = !isDefaultFilters(filters);

  return (
    <div className="container-page py-14 md:py-20">
      <div className="grid gap-6 md:grid-cols-12 md:items-end">
        <h1 className="text-5xl md:col-span-7 md:text-7xl">Properties</h1>
        <p className="max-w-md text-stone md:col-span-5">
          Six fictional homes across Texas. Every price is an illustrative asking price in US dollars, and every home is a demo listing.
        </p>
      </div>

      <div className="mt-10 border-y border-line py-7">
        <PropertyFilters filters={filters} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p role="status" aria-live="polite" className="text-stone">
          <span className="font-semibold text-charcoal">{results.length}</span> of {PROPERTIES.length} homes {filtered ? "match your filters" : "shown"}
        </p>
        {filtered && (
          <Link href="/properties" className="link-quiet font-semibold text-bronze" scroll={false}>
            Reset filters
          </Link>
        )}
      </div>

      {results.length > 0 ? (
        <ul data-stagger className="mt-10 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((p, i) => (
            <li key={p.id} data-stagger-item>
              <PropertyCard property={p} priority={i < 3} headingLevel={2} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-10 grid gap-6 border border-line bg-white p-8 md:grid-cols-12 md:p-12">
          <h2 className="text-4xl md:col-span-5">No homes match every filter</h2>
          <div className="md:col-span-6 md:col-start-7">
            <p className="text-stone">
              The demo has {PROPERTIES.length} homes, priced from {formatUsd(Math.min(...prices))} to {formatUsd(Math.max(...prices))}, with {Math.min(...beds)} to {Math.max(...beds)} bedrooms. Try a higher budget, fewer bedrooms or another city.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link href="/properties" className="btn btn-primary">
                Reset filters
              </Link>
              <Link href="/concierge" className="btn btn-outline">
                Ask the Property Concierge
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
