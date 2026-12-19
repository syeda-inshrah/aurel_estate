import { CITIES, PROPERTY_TYPES, type City, type PropertyType } from "@/data/properties";
import { parseLifestyle, type LifestyleTag } from "@/lib/domain/lifestyle";
import type { Timeline } from "@/lib/domain/qualification";
import type { Preferences } from "./matcher";

export type PreferenceField = keyof Preferences;
export const FIELD_ORDER: PreferenceField[] = ["city", "maxBudget", "minBedrooms", "type"];
/** Every field the concierge can ask about, including the soft ones. */
export type AskField = PreferenceField | "lifestyle" | "timeline";

export type Intent = "greeting" | "help" | "thanks" | "contact" | "viewing";

const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, a: 1, an: 1 };

const CITY_ALIASES: Record<string, City> = { "ft worth": "Fort Worth", "ft. worth": "Fort Worth", atx: "Austin", "san antone": "San Antonio", "dfw": "Dallas" };

const ANY_RE = /\b(any(where)?|no preference|doesn'?t matter|don'?t mind|not sure|either|all|nothing (specific|in particular)|no)\b/i;

function parseCity(text: string, expecting: boolean): City | "any" | undefined {
  const t = text.toLowerCase();
  for (const c of CITIES) if (t.includes(c.toLowerCase())) return c;
  for (const [alias, c] of Object.entries(CITY_ALIASES)) if (new RegExp(`\\b${alias.replace(".", "\\.")}\\b`).test(t)) return c;
  if (/\b(any ?where|any city|all cities|anywhere in texas)\b/.test(t)) return "any";
  if (expecting && (ANY_RE.test(t) || /\b(texas|tx)\b/.test(t))) return "any";
  return undefined;
}

function parseType(text: string, expecting: boolean): PropertyType | "any" | undefined {
  const t = text.toLowerCase();
  if (/\btown ?(house|home)s?\b/.test(t)) return "Townhouse";
  if (/\b(condo(minium)?|apartment|penthouse|flat)s?\b/.test(t)) return "Condo";
  if (/\b(house|single[- ]family|detached|villa)s?\b/.test(t)) return "House";
  for (const ty of PROPERTY_TYPES) if (t.includes(ty.toLowerCase())) return ty;
  if (/\bany (property )?(type|kind)\b/.test(t)) return "any";
  if (expecting && ANY_RE.test(t)) return "any";
  return undefined;
}

function parseBedrooms(text: string, expecting: boolean): number | undefined {
  const t = text.toLowerCase();
  const m = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*\+?\s*-?\s*(bed(room)?s?|br|bd|bdr)\b/);
  const raw = m?.[1] ?? (expecting ? t.match(/^\s*(?:at least\s+)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s*\+?\s*$/)?.[1] : undefined);
  if (!raw) return undefined;
  const n = WORD_NUMBERS[raw] ?? Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : undefined;
}

/** Parse a money amount: "$1.2M", "1,200,000", "900k", "1.5 million". */
function parseBudget(text: string, expecting: boolean): number | undefined {
  const t = text
    .toLowerCase()
    .replace(/bed(room)?s?|br\b|bd\b/g, " ")
    // Durations are not money: "in 2 months", "6 weeks", "a year".
    .replace(/\b(\d+|a|an|one|two|three|four|five|six|twelve)\s*(-|to|–)?\s*(\d+)?\s*(day|week|month|year)s?\b/g, " ");
  const re = /(\$)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|thousand|m|mm|mil|million)?\b/g;
  let strong: number | undefined; // has a $ sign or k/m suffix
  let bare: number | undefined;
  for (const m of t.matchAll(re)) {
    const [, dollar, numRaw, suffix] = m;
    let n = Number(numRaw.replace(/,/g, ""));
    if (!Number.isFinite(n) || n <= 0) continue;
    if (suffix === "k" || suffix === "thousand") n *= 1_000;
    else if (suffix && /^m/.test(suffix)) n *= 1_000_000;
    if (dollar || suffix) {
      strong ??= Math.round(n);
      continue;
    }
    // Bare numbers: large ones are clearly money; small ones only count when
    // the concierge just asked for a budget ("1.2" → $1.2M, "900" → $900K).
    if (n >= 10_000) bare ??= Math.round(n);
    else if (expecting && n <= 20) bare ??= Math.round(n * 1_000_000);
    else if (expecting && n >= 100) bare ??= Math.round(n * 1_000);
    else if (expecting) bare ??= Math.round(n); // e.g. "50" → rejected later as too low
  }
  return strong ?? bare;
}

/** Buying timeline from phrases like "in 2 months", "asap", "next year", "just browsing". */
export function parseTimeline(text: string): Timeline | undefined {
  const t = text.toLowerCase();
  if (/\b(just (browsing|looking)|only (browsing|looking)|window[- ]shopping|no rush|not (in a hurry|sure (yet|when))|exploring|someday|some day|curious)\b/.test(t)) return "browsing";
  if (/\b(asap|as soon as possible|right away|immediately|urgent(ly)?|this month|ready (to buy )?now|next (few |couple of )?weeks?|in (a|two|2|three|3|few) weeks?|within (a|one|1) month)\b/.test(t)) return "asap";
  if (/\b(next year|within (a|one|1) year|in (a|one|1) year|12 months|this time next year)\b/.test(t)) return "6-12m";
  if (/\b(few|couple( of)?) months\b/.test(t)) return "1-3m";
  const m = t.match(/\b(?:in|within|next|over the next|about|around)?\s*(\d{1,2}|one|two|three|four|five|six|nine|twelve)\s*(?:(?:-|to|–)\s*(\d{1,2}|two|three|four|five|six|nine|twelve)\s*)?months?\b/);
  if (m) {
    const n = WORD_NUMBERS[m[2] ?? m[1]] ?? Number(m[2] ?? m[1]);
    if (n <= 1) return "asap";
    if (n <= 3) return "1-3m";
    if (n <= 6) return "3-6m";
    if (n <= 12) return "6-12m";
    return "browsing";
  }
  return undefined;
}

export function parseIntents(text: string): Intent[] {
  const t = text.toLowerCase().trim();
  const out: Intent[] = [];
  if (/^(hi|hello|hey|hiya|good (morning|afternoon|evening)|howdy)\b/.test(t)) out.push("greeting");
  if (/\b(what can you do|how does (this|it) work|help( me)?$|who are you|are you (a )?(real|human|person|bot|ai))\b/.test(t)) out.push("help");
  if (/^(thanks|thank you|thx|great,? thanks|perfect,? thanks)\b/.test(t)) out.push("thanks");
  if (/\b((contact|call|email|reach|text) me|(speak|talk) (to|with) (an? |the )?(agent|advisor|adviser|person|someone|human|realtor)|get in touch|save (my )?(search|details))\b/.test(t)) out.push("contact");
  if (/\b((book|schedule|arrange|request|set up) (a |an )?(viewing|tour|visit|showing|appointment)|see (it|the (home|house|place)|them) in person)\b/.test(t)) out.push("viewing");
  return out;
}

export interface ParseOutcome {
  prefs: Preferences;
  timeline?: Timeline;
  /** undefined: nothing said; []: "nothing specific" in reply to the lifestyle question. */
  lifestyle?: LifestyleTag[];
  intents: Intent[];
  /** True when the user tried to give a budget we will not accept. */
  invalidBudget?: boolean;
}

/**
 * Rule-based extraction of objective property preferences from free text.
 * `expecting` is the field the concierge just asked about, which lets short
 * answers like "3" or "any" be interpreted in context.
 */
export function parseMessage(text: string, expecting?: AskField): ParseOutcome {
  const clean = text.slice(0, 280);
  const prefs: Preferences = {};
  const city = parseCity(clean, expecting === "city");
  if (city) prefs.city = city;
  const type = parseType(clean, expecting === "type");
  if (type) prefs.type = type;
  const beds = parseBedrooms(clean, expecting === "minBedrooms");
  if (beds !== undefined) prefs.minBedrooms = beds;
  const budget = expecting === "minBedrooms" && beds !== undefined ? undefined : parseBudget(clean, expecting === "maxBudget");
  let invalidBudget = false;
  if (budget !== undefined) {
    if (budget >= 50_000 && budget <= 50_000_000) prefs.maxBudget = budget;
    else invalidBudget = true;
  }
  const timeline = parseTimeline(clean);
  let lifestyle: LifestyleTag[] | undefined = parseLifestyle(clean);
  if (!lifestyle.length) lifestyle = expecting === "lifestyle" && ANY_RE.test(clean) ? [] : undefined;
  return { prefs, timeline, lifestyle, intents: parseIntents(clean), invalidBudget };
}
