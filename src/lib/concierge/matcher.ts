import { PROPERTIES, type City, type Property, type PropertyType } from "@/data/properties";
import { formatUsd } from "@/lib/domain/format";
import { describeLifestyle, type LifestyleTag } from "@/lib/domain/lifestyle";

/**
 * Objective, user-selected property preferences only. The concierge never
 * considers people, neighbourhood demographics or any protected trait.
 */
export interface Preferences {
  city?: City | "any";
  maxBudget?: number;
  minBedrooms?: number;
  type?: PropertyType | "any";
}

export type CompletePreferences = Required<Preferences>;

export interface Match {
  property: Property;
  reasons: string[];
}

export type RelaxationId = "any-city" | "raise-budget" | "fewer-bedrooms" | "any-type";

export interface Relaxation {
  id: RelaxationId;
  label: string;
  /** Preferences the user would switch to if they choose this option. */
  prefs: CompletePreferences;
  count: number;
}

export interface MatchResult {
  matches: Match[];
  relaxations: Relaxation[];
}

export const MIN_BUDGET = 50_000;
export const MAX_BUDGET = 50_000_000;

export function isComplete(p: Preferences): p is CompletePreferences {
  return p.city !== undefined && p.maxBudget !== undefined && p.minBedrooms !== undefined && p.type !== undefined;
}

function fits(p: Property, prefs: CompletePreferences): boolean {
  return (
    (prefs.city === "any" || p.city === prefs.city) &&
    p.priceUsd <= prefs.maxBudget &&
    p.bedrooms >= prefs.minBedrooms &&
    (prefs.type === "any" || p.type === prefs.type)
  );
}

function reasonsFor(p: Property, prefs: CompletePreferences): string[] {
  const reasons: string[] = [];
  reasons.push(prefs.city === "any" ? `Located in ${p.city}` : `In ${p.city}, as requested`);
  reasons.push(`${formatUsd(p.priceUsd)} asking price, within your ${formatUsd(prefs.maxBudget)} budget`);
  reasons.push(
    p.bedrooms === prefs.minBedrooms
      ? `${p.bedrooms} bedrooms, exactly what you asked for`
      : `${p.bedrooms} bedrooms, more than your minimum of ${prefs.minBedrooms}`,
  );
  if (prefs.type !== "any") reasons.push(`${p.type}, your preferred type`);
  return reasons;
}

/**
 * Deterministic, authoritative matcher. Results are strictly within every
 * stated constraint (budget included); anything looser is only ever offered
 * as an explicit relaxation the user must choose.
 */
export function matchProperties(prefs: CompletePreferences, catalog: readonly Property[] = PROPERTIES, lifestyle: readonly LifestyleTag[] = []): MatchResult {
  const matches = catalog
    .filter((p) => fits(p, prefs))
    .map((property) => ({ property, reasons: [...reasonsFor(property, prefs), ...lifestyleReasons(property, lifestyle)], overlap: overlap(property, lifestyle) }))
    // Lifestyle only orders results that already meet every hard preference.
    .sort((a, b) => b.overlap - a.overlap || a.property.priceUsd - b.property.priceUsd)
    .map(({ property, reasons }) => ({ property, reasons }));

  if (matches.length > 0) return { matches, relaxations: [] };
  return { matches, relaxations: suggestRelaxations(prefs, catalog) };
}

function suggestRelaxations(prefs: CompletePreferences, catalog: readonly Property[]): Relaxation[] {
  const out: Relaxation[] = [];
  const count = (np: CompletePreferences) => catalog.filter((p) => fits(p, np)).length;

  if (prefs.city !== "any") {
    const np = { ...prefs, city: "any" as const };
    const c = count(np);
    if (c) out.push({ id: "any-city", label: `Search all Texas cities (${c} ${c === 1 ? "home" : "homes"})`, prefs: np, count: c });
  }

  // Lowest price that satisfies every other constraint.
  const overBudget = catalog
    .filter((p) => fits(p, { ...prefs, maxBudget: Number.MAX_SAFE_INTEGER }))
    .map((p) => p.priceUsd)
    .sort((a, b) => a - b);
  if (overBudget.length && overBudget[0] > prefs.maxBudget) {
    const np = { ...prefs, maxBudget: overBudget[0] };
    const c = count(np);
    out.push({ id: "raise-budget", label: `Raise my budget to ${formatUsd(overBudget[0])} (${c} ${c === 1 ? "home" : "homes"})`, prefs: np, count: c });
  }

  const fewerBeds = catalog
    .filter((p) => fits(p, { ...prefs, minBedrooms: 0 }))
    .map((p) => p.bedrooms)
    .sort((a, b) => b - a);
  if (fewerBeds.length && fewerBeds[0] < prefs.minBedrooms) {
    const np = { ...prefs, minBedrooms: fewerBeds[0] };
    const c = count(np);
    out.push({ id: "fewer-bedrooms", label: `Accept ${fewerBeds[0]}+ bedrooms (${c} ${c === 1 ? "home" : "homes"})`, prefs: np, count: c });
  }

  if (prefs.type !== "any") {
    const np = { ...prefs, type: "any" as const };
    const c = count(np);
    if (c) out.push({ id: "any-type", label: `Include any property type (${c} ${c === 1 ? "home" : "homes"})`, prefs: np, count: c });
  }

  return out;
}

const overlap = (p: Property, lifestyle: readonly LifestyleTag[]) => lifestyle.filter((t) => p.lifestyle.includes(t)).length;

function lifestyleReasons(p: Property, lifestyle: readonly LifestyleTag[]): string[] {
  const hits = lifestyle.filter((t) => p.lifestyle.includes(t));
  return hits.length ? [`Suits your interest in ${describeLifestyle(hits)}`] : [];
}

/**
 * Homes meeting every preference that IS known (unknown ones are treated as
 * "any"). Used for emails and qualification, where a lead may not have
 * answered every question. Never returns a home outside a stated preference.
 */
export function matchPartial(prefs: Preferences, lifestyle: readonly LifestyleTag[] = [], catalog: readonly Property[] = PROPERTIES): Match[] {
  const complete: CompletePreferences = {
    city: prefs.city ?? "any",
    maxBudget: prefs.maxBudget ?? Number.MAX_SAFE_INTEGER,
    minBedrooms: prefs.minBedrooms ?? 1,
    type: prefs.type ?? "any",
  };
  return catalog
    .filter((p) => fits(p, complete))
    .map((property) => {
      const reasons: string[] = [];
      if (prefs.city && prefs.city !== "any") reasons.push(`In ${property.city}`);
      if (prefs.maxBudget) reasons.push(`Within your ${formatUsd(prefs.maxBudget)} budget`);
      if (prefs.minBedrooms) reasons.push(`${property.bedrooms} bedrooms`);
      reasons.push(...lifestyleReasons(property, lifestyle));
      return { property, reasons, overlap: overlap(property, lifestyle) };
    })
    .sort((a, b) => b.overlap - a.overlap || a.property.priceUsd - b.property.priceUsd)
    .map(({ property, reasons }) => ({ property, reasons }));
}
