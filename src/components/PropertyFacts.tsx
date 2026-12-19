import { formatNumber } from "@/lib/domain/format";

export function PropertyFacts({ bedrooms, bathrooms, areaSqft, className = "" }: { bedrooms: number; bathrooms: number; areaSqft: number; className?: string }) {
  const items = [
    [`${bedrooms}`, bedrooms === 1 ? "bedroom" : "bedrooms"],
    [`${bathrooms}`, bathrooms === 1 ? "bathroom" : "bathrooms"],
    [formatNumber(areaSqft), "sq ft"],
  ];
  return (
    <dl className={`flex divide-x divide-line text-sm text-stone ${className}`}>
      {items.map(([v, l]) => (
        <div key={l} className="px-3 first:pl-0 last:pr-0">
          <dt className="sr-only">{l}</dt>
          <dd>
            <span className="font-semibold text-charcoal">{v}</span> {l}
          </dd>
        </div>
      ))}
    </dl>
  );
}
