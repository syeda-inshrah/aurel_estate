import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/components/Gallery";
import { PropertyCard } from "@/components/PropertyCard";
import { RevealWords } from "@/components/motion/RevealWords";
import { getPropertyBySlug, getRelatedProperties, PROPERTIES } from "@/data/properties";
import { formatNumber, formatUsd } from "@/lib/domain/format";

export const dynamicParams = false; // unknown slugs return a real 404

export function generateStaticParams() {
  return PROPERTIES.map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = getPropertyBySlug((await params).slug);
  if (!p) return { title: "Home not found" };
  return { title: `${p.name}, ${p.city}`, description: `${p.summary} Fictional demo listing.` };
}

export default async function PropertyPage({ params }: Props) {
  const p = getPropertyBySlug((await params).slug);
  if (!p) notFound();
  const related = getRelatedProperties(p);

  const facts: [string, string][] = [
    ["Asking price", `${formatUsd(p.priceUsd)} USD (illustrative)`],
    ["City", `${p.city}, Texas`],
    ["Type", p.type],
    ["Bedrooms", String(p.bedrooms)],
    ["Bathrooms", String(p.bathrooms)],
    ["Interior area", `${formatNumber(p.areaSqft)} sq ft`],
    ["Availability", p.availability],
    ["Listing ID", p.id],
  ];

  return (
    <>
      <div className="container-page pt-8">
        <nav aria-label="Breadcrumb" className="text-sm text-stone">
          <ol className="flex flex-wrap gap-2">
            <li>
              <Link href="/properties" className="link-quiet">
                Properties
              </Link>
              <span aria-hidden="true" className="ml-2">/</span>
            </li>
            <li aria-current="page" className="text-charcoal">
              {p.name}
            </li>
          </ol>
        </nav>
      </div>

      <article className="container-page pb-20 pt-6">
        <header className="grid gap-4 md:grid-cols-12 md:items-end">
          <div className="intro md:col-span-8">
            <p className="text-stone">
              {p.city}, {p.type}
            </p>
            <h1 className="mt-2 text-5xl md:text-7xl">{p.name}</h1>
          </div>
          <p className="intro font-display text-4xl text-forest [--d:1] md:col-span-4 md:text-right">{formatUsd(p.priceUsd)}</p>
        </header>

        <div className="mt-10 grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="intro [--d:2]">
              <Gallery images={p.images} name={p.name} />
            </div>
            <div className="mt-12 grid gap-10 md:grid-cols-8">
              <div data-reveal className="space-y-5 text-[1.075rem] md:col-span-5">
                <h2 className="text-4xl">The home</h2>
                <p className="font-display text-2xl leading-snug text-forest">{p.summary}</p>
                {p.description.map((para) => (
                  <p key={para}>{para}</p>
                ))}
              </div>
              <div className="md:col-span-3">
                <h2 className="font-sans text-sm font-semibold">Features</h2>
                <ul data-stagger className="mt-3 divide-y divide-line border-y border-line">
                  {p.amenities.map((a) => (
                    <li key={a} data-stagger-item className="py-2.5 text-stone">
                      {a}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4" aria-labelledby="facts-title">
            <div className="lg:sticky lg:top-28">
              <div className="intro border border-line bg-white p-7 [--d:3]">
                <h2 id="facts-title" className="text-3xl">
                  Key facts
                </h2>
                <dl className="mt-4 divide-y divide-line">
                  {facts.map(([k, v], i) => (
                    <div key={k} className="intro flex justify-between gap-4 py-2.5 text-[0.95rem]" style={{ "--d": 4 + i * 0.5 } as React.CSSProperties}>
                      <dt className="text-stone">{k}</dt>
                      <dd className="text-right font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <Link href={`/viewing?property=${p.id}`} className="btn btn-primary mt-7 w-full">
                  Request a Demo Viewing
                </Link>
                <Link href="/concierge" className="btn btn-outline mt-3 w-full">
                  Ask the Property Concierge
                </Link>
                <p className="mt-5 text-sm text-stone">
                  A fictional demo listing. No real viewing, agent contact or transaction will result from a request.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </article>

      <section aria-labelledby="related-title" className="border-t border-line bg-ivory-deep">
        <div className="container-page py-20">
          <h2 id="related-title" data-words className="text-4xl md:text-5xl">
            <RevealWords text="Related homes" />
          </h2>
          <ul data-stagger className="mt-10 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((r) => (
              <li key={r.id} data-stagger-item>
                <PropertyCard property={r} />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
