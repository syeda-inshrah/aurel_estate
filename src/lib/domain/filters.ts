import { CITIES, PROPERTY_TYPES, type City, type Property, type PropertyType } from "@/data/properties";

export const SORTS = ["featured", "price-asc", "price-desc"] as const;
export type Sort = (typeof SORTS)[number];

export interface PropertyFilters {
  q: string;
  city: City | "all";
  type: PropertyType | "all";
  maxPrice: number | null;
  minBeds: number | null;
  sort: Sort;
}

export const DEFAULT_FILTERS: PropertyFilters = { q: "", city: "all", type: "all", maxPrice: null, minBeds: null, sort: "featured" };

export const BUDGET_OPTIONS = [500000, 750000, 1000000, 1250000, 1500000, 2000000] as const;
export const BED_OPTIONS = [1, 2, 3, 4, 5] as const;

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function first(params: RawParams, key: string): string | undefined {
  if (params instanceof URLSearchParams) return params.get(key) ?? undefined;
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}

function caseInsensitive<T extends string>(list: readonly T[], value: string | undefined): T | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  return list.find((x) => x.toLowerCase() === v || x.toLowerCase().replace(/\s+/g, "-") === v);
}

function positiveInt(value: string | undefined, max: number): number | null {
  if (!value || !/^\d{1,9}$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return n > 0 && n <= max ? n : null;
}

/**
 * Parse untrusted query parameters into filters. Malformed values are dropped,
 * never thrown, so a hand-edited URL simply falls back to defaults.
 */
export function parseFilters(params: RawParams): PropertyFilters {
  const q = (first(params, "q") ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);
  return {
    q,
    city: caseInsensitive(CITIES, first(params, "city")) ?? "all",
    type: caseInsensitive(PROPERTY_TYPES, first(params, "type")) ?? "all",
    maxPrice: positiveInt(first(params, "maxPrice"), 100_000_000),
    minBeds: positiveInt(first(params, "minBeds"), 20),
    sort: (SORTS as readonly string[]).includes(first(params, "sort") ?? "") ? (first(params, "sort") as Sort) : "featured",
  };
}

/** Serialize only non-default filters, so URLs stay short and shareable. */
export function filtersToSearchParams(f: PropertyFilters): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.q) sp.set("q", f.q);
  if (f.city !== "all") sp.set("city", f.city);
  if (f.type !== "all") sp.set("type", f.type);
  if (f.maxPrice) sp.set("maxPrice", String(f.maxPrice));
  if (f.minBeds) sp.set("minBeds", String(f.minBeds));
  if (f.sort !== "featured") sp.set("sort", f.sort);
  return sp;
}

export function isDefaultFilters(f: PropertyFilters): boolean {
  return filtersToSearchParams(f).toString() === "";
}

function matchesText(p: Property, q: string): boolean {
  if (!q) return true;
  const hay = [p.name, p.city, p.type, p.summary, ...p.amenities, p.id].join(" ").toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => hay.includes(term));
}

/** All filters combine with AND logic. */
export function applyFilters(list: readonly Property[], f: PropertyFilters): Property[] {
  const out = list.filter(
    (p) =>
      (f.city === "all" || p.city === f.city) &&
      (f.type === "all" || p.type === f.type) &&
      (f.maxPrice === null || p.priceUsd <= f.maxPrice) &&
      (f.minBeds === null || p.bedrooms >= f.minBeds) &&
      matchesText(p, f.q),
  );
  const sorted = [...out];
  if (f.sort === "price-asc") sorted.sort((a, b) => a.priceUsd - b.priceUsd);
  else if (f.sort === "price-desc") sorted.sort((a, b) => b.priceUsd - a.priceUsd);
  else sorted.sort((a, b) => a.featuredRank - b.featuredRank);
  return sorted;
}
