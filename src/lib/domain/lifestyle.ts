/**
 * Lifestyle preferences: a fixed vocabulary of objective home features. Each tag
 * is attached to a listing only when its own amenities or description support
 * it (see PROPERTIES), so recommendations never invent a feature. Lifestyle
 * tags rank results; they are never used for lead scoring and never describe
 * people or neighbourhood demographics.
 */
export const LIFESTYLE_TAGS = [
  "pool",
  "views",
  "waterfront",
  "outdoor-living",
  "home-office",
  "garden",
  "city-living",
  "entertaining",
  "fireplace",
  "guest-space",
  "low-maintenance",
] as const;
export type LifestyleTag = (typeof LIFESTYLE_TAGS)[number];

export const LIFESTYLE_LABELS: Record<LifestyleTag, string> = {
  pool: "a pool",
  views: "views",
  waterfront: "waterfront living",
  "outdoor-living": "outdoor living",
  "home-office": "a home office",
  garden: "a garden and mature trees",
  "city-living": "walkable city living",
  entertaining: "space to entertain",
  fireplace: "a fireplace",
  "guest-space": "guest or flexible rooms",
  "low-maintenance": "low-maintenance, lock-and-leave living",
};

/** Short labels for quick-reply buttons. */
export const LIFESTYLE_CHIPS: Record<LifestyleTag, string> = {
  pool: "Pool",
  views: "Views",
  waterfront: "Waterfront",
  "outdoor-living": "Outdoor living",
  "home-office": "Home office",
  garden: "Garden",
  "city-living": "City living",
  entertaining: "Entertaining",
  fireplace: "Fireplace",
  "guest-space": "Guest rooms",
  "low-maintenance": "Low maintenance",
};

const KEYWORDS: Record<LifestyleTag, RegExp> = {
  pool: /\b(pool|swim(ming)?)\b/,
  // "views", not "view": "I'd like to view it" is not a lifestyle preference.
  views: /\b(views|skyline|panoram\w*|vistas?|(a|great|nice|city|lake|water) view)\b/,
  waterfront: /\b(lake|lakeside|lakefront|water(front|side)?|river)\b/,
  "outdoor-living": /\b(outdoor|terrace|patio|courtyard|deck|al ?fresco|balcony|roof ?top)\b/,
  "home-office": /\b(home office|office|study|work(ing)? from home|wfh|remote work)\b/,
  garden: /\b(garden|yard|trees?|oaks?|green ?space|nature|landscap\w*)\b/,
  "city-living": /\b(walkable|downtown|urban|city living|city life|near (the )?city|close to (the )?city)\b/,
  entertaining: /\b(entertain\w*|host(ing)?|dinner part(y|ies)|guests over)\b/,
  fireplace: /\b(fire ?place|hearth)\b/,
  "guest-space": /\b(guest (room|suite|house)|in-?laws?|flexible rooms?|studio|visitors)\b/,
  "low-maintenance": /\b(low[- ]maintenance|lock[- ]and[- ]leave|easy to maintain|travel a lot|no yard work)\b/,
};

export function parseLifestyle(text: string): LifestyleTag[] {
  const t = text.toLowerCase();
  return LIFESTYLE_TAGS.filter((tag) => KEYWORDS[tag].test(t));
}

export function describeLifestyle(tags: readonly LifestyleTag[]): string {
  const labels = tags.map((t) => LIFESTYLE_LABELS[t]);
  if (labels.length <= 1) return labels.join("");
  return `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}
