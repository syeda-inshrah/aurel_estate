import { z } from "zod";
import { CITIES, PROPERTY_TYPES, type Property } from "@/data/properties";
import { formatUsd } from "@/lib/domain/format";
import { describeLifestyle, LIFESTYLE_CHIPS, LIFESTYLE_TAGS, type LifestyleTag } from "@/lib/domain/lifestyle";
import { TIMELINE_LABELS, TIMELINES, type Timeline } from "@/lib/domain/qualification";
import { isComplete, matchProperties, MAX_BUDGET, MIN_BUDGET, type Preferences, type Relaxation } from "./matcher";
import { FIELD_ORDER, parseMessage, type AskField, type Intent, type PreferenceField } from "./parser";

export type ConciergeMode = "rule" | "ai";

export const preferencesSchema = z
  .object({
    city: z.enum([...CITIES, "any"]).optional(),
    maxBudget: z.number().int().min(MIN_BUDGET).max(MAX_BUDGET).optional(),
    minBedrooms: z.number().int().min(1).max(10).optional(),
    type: z.enum([...PROPERTY_TYPES, "any"]).optional(),
  })
  .strict();

/**
 * Soft preferences. timeline "skip" means the buyer preferred not to say;
 * lifestyle [] means "nothing specific". Both undefined = not asked yet.
 */
export const profileSchema = z
  .object({
    timeline: z.enum([...TIMELINES, "skip"]).optional(),
    lifestyle: z.array(z.enum(LIFESTYLE_TAGS)).max(LIFESTYLE_TAGS.length).optional(),
  })
  .strict();
export type Profile = z.infer<typeof profileSchema>;

const ASK_FIELDS = ["city", "maxBudget", "minBedrooms", "type", "lifestyle", "timeline"] as const;

export const conciergeRequestSchema = z
  .object({
    prefs: preferencesSchema.default({}),
    profile: profileSchema.default({}),
    message: z.string().trim().min(1).max(280).optional(),
    expecting: z.enum(ASK_FIELDS).optional(),
    /** The field a quick reply answered (quick replies send no message). */
    answered: z.enum(ASK_FIELDS).optional(),
  })
  .strict();

export type ConciergeRequest = z.input<typeof conciergeRequestSchema>;
type ParsedRequest = z.output<typeof conciergeRequestSchema>;

export interface QuickReply {
  label: string;
  /** Patch applied when the reply is chosen. */
  set: { prefs?: Preferences; profile?: Profile };
}

export interface Question {
  field: AskField;
  prompt: string;
  quickReplies: QuickReply[];
}

export interface RecommendationCard {
  id: string;
  slug: string;
  name: string;
  city: string;
  type: string;
  priceUsd: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  image: { src: string; alt: string };
  reasons: string[];
}

export interface ConciergeResponse {
  prefs: Preferences;
  profile: Profile;
  reply: string;
  question?: Question;
  results?: RecommendationCard[];
  relaxations?: { label: string; prefs: Preferences }[];
  /** Invite the buyer to save the search and be contacted (contact details are collected in the page, never here). */
  offerCapture?: boolean;
  mode: ConciergeMode;
  notice?: string;
}

const QUESTIONS: Record<AskField, Omit<Question, "field">> = {
  city: {
    prompt: "Which Texas city would you like to live in?",
    quickReplies: [...CITIES.map((c) => ({ label: c, set: { prefs: { city: c } } })), { label: "Anywhere in Texas", set: { prefs: { city: "any" as const } } }],
  },
  maxBudget: {
    prompt: "What is the most you would like to spend? Prices are in US dollars.",
    quickReplies: [500_000, 750_000, 1_000_000, 1_250_000, 1_500_000, 2_000_000].map((n) => ({ label: `Up to ${formatUsd(n)}`, set: { prefs: { maxBudget: n } } })),
  },
  minBedrooms: {
    prompt: "How many bedrooms do you need, at minimum?",
    quickReplies: [1, 2, 3, 4, 5].map((n) => ({ label: `${n}+ bedrooms`, set: { prefs: { minBedrooms: n } } })),
  },
  type: {
    prompt: "Do you prefer a particular kind of home?",
    quickReplies: [...PROPERTY_TYPES.map((t) => ({ label: t, set: { prefs: { type: t } } })), { label: "No preference", set: { prefs: { type: "any" as const } } }],
  },
  lifestyle: {
    prompt: "Is there anything that matters for how you live? A pool, a home office, outdoor space or views, for example. You can also type several.",
    quickReplies: [
      ...(["pool", "views", "home-office", "outdoor-living", "garden", "city-living", "entertaining"] as const).map((t) => ({ label: LIFESTYLE_CHIPS[t], set: { profile: { lifestyle: [t] } } })),
      { label: "Nothing specific", set: { profile: { lifestyle: [] } } },
    ],
  },
  timeline: {
    prompt: "When are you hoping to buy? It helps an advisor plan, and you can skip it.",
    quickReplies: [...TIMELINES.map((t) => ({ label: TIMELINE_LABELS[t], set: { profile: { timeline: t } } })), { label: "Prefer not to say", set: { profile: { timeline: "skip" as const } } }],
  },
};

export function questionFor(field: AskField): Question {
  return { field, ...QUESTIONS[field] };
}

export function nextMissingField(p: Preferences): PreferenceField | undefined {
  return FIELD_ORDER.find((f) => p[f] === undefined);
}

export function toCard(property: Property, reasons: string[]): RecommendationCard {
  return {
    id: property.id, slug: property.slug, name: property.name, city: property.city, type: property.type, priceUsd: property.priceUsd,
    bedrooms: property.bedrooms, bathrooms: property.bathrooms, areaSqft: property.areaSqft,
    image: { src: property.images[0].src, alt: property.images[0].alt }, reasons,
  };
}

export function describePreferences(p: Preferences): string {
  const parts: string[] = [];
  if (p.type && p.type !== "any") parts.push(p.type.toLowerCase());
  else parts.push("home");
  if (p.city) parts.push(p.city === "any" ? "anywhere in Texas" : `in ${p.city}`);
  if (p.minBedrooms) parts.push(`with ${p.minBedrooms}+ bedrooms`);
  if (p.maxBudget) parts.push(`up to ${formatUsd(p.maxBudget)}`);
  return `a ${parts.join(" ")}`;
}

const INTENT_REPLIES: Partial<Record<Intent, string>> = {
  greeting: "Hello, and welcome to Aurel Estates.",
  help: "I'm a guided property concierge for this demonstration, not a person. I match your preferences against the six fictional Texas homes on this site, explain why each one fits, and can save your search for an advisor.",
  thanks: "You're very welcome.",
};

export interface Extracted {
  prefs: Preferences;
  timeline?: Timeline;
  lifestyle?: LifestyleTag[];
}

/**
 * Produce the next concierge turn from validated state and an optional
 * message. `extracted` lets an AI adapter supply what it understood; the
 * reply, the questions and the matching stay deterministic, so the concierge
 * can only ever recommend real listings.
 */
export function conciergeTurn(input: ConciergeRequest, opts: { mode?: ConciergeMode; extracted?: Extracted; notice?: string } = {}): ConciergeResponse {
  const req: ParsedRequest = conciergeRequestSchema.parse(input);
  const mode = opts.mode ?? "rule";
  const prefs: Preferences = { ...req.prefs };
  const profile: Profile = { ...req.profile };
  const intro: string[] = [];
  let learnedSearch = !req.message && req.answered !== "timeline"; // a quick reply always changes the search, except timeline
  let intents: Intent[] = [];

  if (req.message) {
    const parsed = parseMessage(req.message, req.expecting);
    const ext = opts.extracted ?? { prefs: parsed.prefs, timeline: parsed.timeline, lifestyle: parsed.lifestyle };
    intents = parsed.intents;
    const learned = Object.entries(ext.prefs).filter(([, v]) => v !== undefined);
    Object.assign(prefs, Object.fromEntries(learned));
    if (ext.lifestyle !== undefined) profile.lifestyle = ext.lifestyle.length ? [...new Set([...(profile.lifestyle ?? []), ...ext.lifestyle])] : (profile.lifestyle ?? []);
    if (ext.timeline) profile.timeline = ext.timeline;
    else if (req.expecting === "timeline" && !learned.length && !intents.length) profile.timeline = "skip"; // "dunno" etc.
    learnedSearch = learned.length > 0 || ext.lifestyle !== undefined;

    for (const i of intents) if (INTENT_REPLIES[i]) intro.push(INTENT_REPLIES[i]!);
    if (parsed.invalidBudget && !opts.extracted) intro.push(`Budgets between ${formatUsd(MIN_BUDGET)} and ${formatUsd(MAX_BUDGET)} are supported.`);
    else if (!learned.length && ext.lifestyle === undefined && !ext.timeline && !intents.length && req.expecting !== "timeline") intro.push("I didn't catch a preference in that.");
  }

  const base = { prefs, profile, mode, notice: opts.notice };
  const say = (...parts: (string | undefined | false)[]) => [...intro, ...parts].filter(Boolean).join(" ").trim();

  if (intents.includes("contact")) {
    return { ...base, reply: say("I can save your search and preferences so an advisor can follow up. It takes three short questions, and you decide what we may send you."), offerCapture: true };
  }

  const missing = nextMissingField(prefs);
  if (missing) {
    const known = Object.keys(prefs).length > 0 ? `Noted: ${describePreferences(prefs)}.` : undefined;
    const viewingHint = intents.includes("viewing") ? "Happy to help you see a home. First, let's find the right one." : undefined;
    const q = questionFor(missing);
    return { ...base, reply: say(viewingHint, known, q.prompt), question: q };
  }
  if (!isComplete(prefs)) throw new Error("unreachable");

  // Lifestyle only orders results, so it is asked only when there is something to order.
  if (profile.lifestyle === undefined && matchProperties(prefs).matches.length > 0) {
    const q = questionFor("lifestyle");
    return { ...base, reply: say(`Noted: ${describePreferences(prefs)}.`, q.prompt), question: q };
  }

  // Only a timeline answer (or a pure greeting/thanks): acknowledge it without repeating the homes.
  if (!learnedSearch) {
    if (intents.includes("viewing")) return { ...base, reply: say('Choose "Request a viewing" on any of the homes above. Requests stay pending until an advisor confirms the time.') };
    const t = profile.timeline && profile.timeline !== "skip" ? `Thank you: buying ${TIMELINE_LABELS[profile.timeline].toLowerCase()}.` : profile.timeline === "skip" ? "No problem." : undefined;
    return { ...base, reply: say(t, "Would you like me to save this search so an advisor can follow up? You can also request a viewing from any home above."), offerCapture: true };
  }

  const lifestyle = (profile.lifestyle ?? []) as LifestyleTag[];
  const { matches, relaxations } = matchProperties(prefs, undefined, lifestyle);
  const askTimeline = profile.timeline === undefined ? questionFor("timeline") : undefined;
  if (matches.length > 0) {
    const n = matches.length;
    const fitNote =
      lifestyle.length && !matches.some((m) => m.property.lifestyle.some((t) => lifestyle.includes(t)))
        ? ` None of them offers ${describeLifestyle(lifestyle)}, so they are ordered by price.`
        : lifestyle.length
          ? ` Homes with ${describeLifestyle(lifestyle)} come first.`
          : "";
    return {
      ...base,
      reply: say(`For ${describePreferences(prefs)}, ${n === 1 ? "one demo home matches" : `${n} demo homes match`} every preference.${fitNote}`, askTimeline?.prompt),
      results: matches.map((m) => toCard(m.property, m.reasons)),
      question: askTimeline,
      offerCapture: !askTimeline,
    };
  }
  return {
    ...base,
    reply: say(
      `None of the six demo homes fits ${describePreferences(prefs)}.` +
        (relaxations.length ? " I won't show homes outside your preferences unless you choose to widen them:" : " You could start over with different preferences."),
    ),
    relaxations: relaxations.map((r: Relaxation) => ({ label: r.label, prefs: r.prefs })),
    offerCapture: true,
  };
}
