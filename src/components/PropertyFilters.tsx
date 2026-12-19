"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { CITIES, PROPERTY_TYPES } from "@/data/properties";
import { BED_OPTIONS, BUDGET_OPTIONS, filtersToSearchParams, parseFilters, type PropertyFilters as Filters } from "@/lib/domain/filters";
import { formatUsd } from "@/lib/domain/format";

/**
 * A plain GET form (works without JavaScript), enhanced to update the URL as
 * soon as a control changes. The server renders the results from the URL.
 */
export function PropertyFilters({ filters }: { filters: Filters }) {
  const router = useRouter();
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = () => {
    const form = formRef.current;
    if (!form) return;
    const raw = new URLSearchParams();
    for (const [k, v] of new FormData(form)) if (typeof v === "string" && v !== "") raw.set(k, v);
    const qs = filtersToSearchParams(parseFilters(raw)).toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  const key = filtersToSearchParams(filters).toString();

  return (
    <form
      key={key}
      ref={formRef}
      method="get"
      action="/properties"
      role="search"
      aria-label="Filter homes"
      aria-busy={pending}
      onChange={(e) => {
        if ((e.target as HTMLElement).getAttribute("name") === "q") {
          clearTimeout(debounce.current);
          debounce.current = setTimeout(apply, 350);
        } else apply();
      }}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
      className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-12"
    >
      <div className="sm:col-span-2 lg:col-span-4">
        <label htmlFor="f-q" className="field-label">
          Search
        </label>
        <input id="f-q" name="q" type="search" defaultValue={filters.q} maxLength={60} placeholder="Terrace, pool, study…" className="field" />
      </div>
      <div className="lg:col-span-2">
        <label htmlFor="f-city" className="field-label">
          City
        </label>
        <select id="f-city" name="city" defaultValue={filters.city} className="field">
          <option value="all">All cities</option>
          {CITIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="lg:col-span-2">
        <label htmlFor="f-price" className="field-label">
          Max budget (USD)
        </label>
        <select id="f-price" name="maxPrice" defaultValue={filters.maxPrice ?? ""} className="field">
          <option value="">Any price</option>
          {BUDGET_OPTIONS.map((b) => (
            <option key={b} value={b}>
              Up to {formatUsd(b)}
            </option>
          ))}
          {filters.maxPrice && !(BUDGET_OPTIONS as readonly number[]).includes(filters.maxPrice) && (
            <option value={filters.maxPrice}>Up to {formatUsd(filters.maxPrice)}</option>
          )}
        </select>
      </div>
      <div className="lg:col-span-2">
        <label htmlFor="f-beds" className="field-label">
          Bedrooms
        </label>
        <select id="f-beds" name="minBeds" defaultValue={filters.minBeds ?? ""} className="field">
          <option value="">Any</option>
          {BED_OPTIONS.map((b) => (
            <option key={b} value={b}>
              {b}+
            </option>
          ))}
        </select>
      </div>
      <div className="lg:col-span-2">
        <label htmlFor="f-type" className="field-label">
          Type
        </label>
        <select id="f-type" name="type" defaultValue={filters.type} className="field">
          <option value="all">All types</option>
          {PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-end justify-between gap-4">
        <div>
          <label htmlFor="f-sort" className="field-label">
            Sort
          </label>
          <select id="f-sort" name="sort" defaultValue={filters.sort} className="field min-w-56">
            <option value="featured">Featured</option>
            <option value="price-asc">Price, low to high</option>
            <option value="price-desc">Price, high to low</option>
          </select>
        </div>
        <noscript>
          <button type="submit" className="btn btn-primary">
            Apply filters
          </button>
        </noscript>
      </div>
    </form>
  );
}
