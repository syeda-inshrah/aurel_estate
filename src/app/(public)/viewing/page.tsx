import type { Metadata } from "next";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import Link from "next/link";
import { ViewingForm } from "@/components/ViewingForm";
import { getPropertyById } from "@/data/properties";
import { formatUsd, todayInTexas } from "@/lib/domain/format";
import { dateBounds } from "@/lib/domain/viewing";

export const metadata: Metadata = {
  title: "Request a demo viewing",
  description: "Request a demo viewing of a fictional Aurel Estates home. No real appointment is made.",
};

export default async function ViewingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]);
  // Only accept a known property id and a plain integer budget from the URL.
  const property = getPropertyById(one("property") ?? "");
  const budgetRaw = one("budget") ?? "";
  const budget = /^\d{5,8}$/.test(budgetRaw) ? budgetRaw : "";
  const now = new Date();

  return (
    <div className="container-page grid gap-12 py-14 md:py-20 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <h1 className="intro text-5xl md:text-6xl">Request a demo viewing</h1>
        <p className="intro mt-5 text-stone [--d:1]">
          Choose a home and a preferred time. Your request is saved and given a reference, and it appears in the demo inquiry dashboard.
        </p>
        <p className="intro mt-4 text-stone [--d:1.5]">This is a demonstration. Availability is not real, and no viewing, call or agent contact will be arranged.</p>
        {property && (
          <div className="intro mt-8 border-t border-line pt-6 [--d:2]">
            <div className="relative aspect-[4/3] overflow-hidden bg-ivory-deep">
              <ResponsiveImage src={property.images[0].src} alt={property.images[0].alt} sizes="(min-width: 1024px) 30vw, 100vw" className="object-cover" />
            </div>
            <p className="mt-3 text-sm text-stone">
              {property.city}, {property.type}
            </p>
            <p className="font-display text-3xl">{property.name}</p>
            <p className="font-semibold text-forest">{formatUsd(property.priceUsd)}</p>
            <Link href={`/properties/${property.slug}`} className="link-quiet mt-2 inline-block text-sm font-semibold text-bronze">
              Back to the home
            </Link>
          </div>
        )}
      </div>
      <div className="intro lg:col-span-7 lg:col-start-6 [--d:2.5]">
        <ViewingForm
          initial={{ propertyId: property?.id ?? "", budget, fromConcierge: one("from") === "concierge" && Boolean(property) }}
          bounds={dateBounds(now)}
          todayTexas={todayInTexas(now)}
        />
      </div>
    </div>
  );
}
