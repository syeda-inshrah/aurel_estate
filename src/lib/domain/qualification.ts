/**
 * Transparent lead qualification. Scores only purchase intent and fit:
 * buying timeline, whether a viewing was requested, whether the stated budget
 * fits a listing, and whether a phone number was offered for follow-up.
 * It never uses name, email, age, family, ethnicity, religion, disability,
 * location of origin or any other personal or protected characteristic, and
 * lifestyle preferences are used for matching only, never for scoring.
 */
export const TIMELINES = ["asap", "1-3m", "3-6m", "6-12m", "browsing"] as const;
export type Timeline = (typeof TIMELINES)[number];

export const TIMELINE_LABELS: Record<Timeline, string> = {
  asap: "Within a month",
  "1-3m": "In 1–3 months",
  "3-6m": "In 3–6 months",
  "6-12m": "In 6–12 months",
  browsing: "Just browsing",
};

export const QUALIFICATION_TIERS = ["hot", "warm", "cold"] as const;
export type QualificationTier = (typeof QUALIFICATION_TIERS)[number];
export const TIER_LABELS: Record<QualificationTier, string> = { hot: "Hot", warm: "Warm", cold: "Cold" };

export const TIMELINE_POINTS: Record<Timeline, number> = { asap: 40, "1-3m": 30, "3-6m": 15, "6-12m": 5, browsing: 0 };
export const VIEWING_POINTS = 25;
export const BUDGET_FIT_POINTS = 15;
export const BUDGET_STATED_POINTS = 5;
export const PHONE_POINTS = 5;
export const HOT_THRESHOLD = 60;
export const WARM_THRESHOLD = 30;

export interface QualificationInput {
  timeline?: Timeline | null;
  viewingRequested: boolean;
  /** Budget stated by the buyer (USD). */
  budgetUsd?: number | null;
  /** Number of listings within the budget and the buyer's hard criteria. */
  matchingHomes: number;
  phoneProvided: boolean;
}

export interface Qualification {
  tier: QualificationTier;
  score: number;
  reasons: { label: string; points: number }[];
}

export function qualifyLead(input: QualificationInput): Qualification {
  const reasons: { label: string; points: number }[] = [];
  if (input.timeline) reasons.push({ label: `Buying timeline: ${TIMELINE_LABELS[input.timeline].toLowerCase()}`, points: TIMELINE_POINTS[input.timeline] });
  else reasons.push({ label: "Buying timeline not stated", points: 0 });
  if (input.viewingRequested) reasons.push({ label: "Requested a viewing", points: VIEWING_POINTS });
  if (input.budgetUsd) {
    if (input.matchingHomes > 0) reasons.push({ label: `Budget fits ${input.matchingHomes} listing${input.matchingHomes === 1 ? "" : "s"}`, points: BUDGET_FIT_POINTS });
    else reasons.push({ label: "Budget stated, but no listing fits it yet", points: BUDGET_STATED_POINTS });
  } else reasons.push({ label: "Budget not stated", points: 0 });
  if (input.phoneProvided) reasons.push({ label: "Phone number provided for follow-up", points: PHONE_POINTS });

  const score = reasons.reduce((s, r) => s + r.points, 0);
  let tier: QualificationTier = score >= HOT_THRESHOLD ? "hot" : score >= WARM_THRESHOLD ? "warm" : "cold";
  // Someone who says they are only browsing is never treated as a hot lead.
  if (input.timeline === "browsing" && tier === "hot") {
    tier = "warm";
    reasons.push({ label: "Capped at Warm: buyer said they are just browsing", points: 0 });
  }
  return { tier, score, reasons };
}

/** Plain-language rules, shown in the admin dashboard and docs. */
export const QUALIFICATION_RULES = [
  `Timeline: within a month +${TIMELINE_POINTS.asap}, 1–3 months +${TIMELINE_POINTS["1-3m"]}, 3–6 months +${TIMELINE_POINTS["3-6m"]}, 6–12 months +${TIMELINE_POINTS["6-12m"]}, browsing or not stated +0`,
  `Requested a viewing +${VIEWING_POINTS}`,
  `Budget fits at least one listing +${BUDGET_FIT_POINTS} (stated but no fit +${BUDGET_STATED_POINTS})`,
  `Phone number provided +${PHONE_POINTS}`,
  `Hot ≥ ${HOT_THRESHOLD}, Warm ${WARM_THRESHOLD}–${HOT_THRESHOLD - 1}, Cold < ${WARM_THRESHOLD}. "Just browsing" is never Hot.`,
  "Never scored: name, email, age, family status, ethnicity, religion, disability, origin, or lifestyle preferences.",
];
