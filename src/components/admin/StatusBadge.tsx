import {
  EMAIL_STATE_LABELS, JOB_STATE_LABELS, LEAD_STATUS_LABELS, VIEWING_STATUS_LABELS,
  type EmailState, type JobState, type LeadStatus, type ViewingStatus,
} from "@/lib/domain/lead";
import { TIER_LABELS, type QualificationTier } from "@/lib/domain/qualification";

const STATUS_STYLE: Record<LeadStatus, string> = {
  new: "bg-forest text-ivory",
  in_review: "bg-champagne text-forest",
  contacted: "border border-forest text-forest",
  closed: "bg-ivory-deep text-stone",
};
const chip = "inline-block whitespace-nowrap px-2 py-0.5 text-xs font-semibold";

export function LeadStatusBadge({ status }: { status: LeadStatus }) {
  return <span className={`${chip} ${STATUS_STYLE[status]}`}>{LEAD_STATUS_LABELS[status]}</span>;
}

/** Tier colours are paired with the text label, so meaning never relies on colour alone. */
const TIER_STYLE: Record<QualificationTier, string> = {
  hot: "bg-[#8a3324] text-white",
  warm: "bg-champagne text-forest",
  cold: "border border-stone/60 text-stone",
};
export function TierBadge({ tier, score }: { tier: QualificationTier; score?: number }) {
  return (
    <span className={`${chip} ${TIER_STYLE[tier]}`}>
      {TIER_LABELS[tier]}
      {score !== undefined && <span className="font-normal"> · {score}</span>}
    </span>
  );
}

const VIEWING_STYLE: Record<ViewingStatus, string> = {
  pending: "border border-bronze text-bronze",
  confirmed: "bg-forest text-ivory",
  cancelled: "bg-ivory-deep text-stone line-through decoration-stone/60",
};
export function ViewingStatusBadge({ status }: { status: ViewingStatus }) {
  return <span className={`${chip} ${VIEWING_STYLE[status]}`}>{VIEWING_STATUS_LABELS[status]}</span>;
}

function Dot({ tone, label }: { tone: "bad" | "muted" | "good"; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-sm ${tone === "bad" ? "text-error" : tone === "muted" ? "text-stone" : "text-forest"}`}>
      <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${tone === "bad" ? "bg-error" : tone === "muted" ? "bg-stone" : "bg-forest"}`} />
      {label}
    </span>
  );
}

export function JobStateBadge({ state, result }: { state: JobState; result?: string | null }) {
  const tone = state === "failed" || state === "unknown" ? "bad" : state === "pending" || state === "processing" || state === "simulated" ? "muted" : "good";
  return <Dot tone={tone} label={`${JOB_STATE_LABELS[state]}${state === "delivered" && result ? ` (${result})` : ""}`} />;
}

export function EmailStateBadge({ state }: { state: EmailState }) {
  const tone = state === "failed" || state === "unknown" || state === "blocked" ? "bad" : state === "sent" ? "good" : "muted";
  return <Dot tone={tone} label={EMAIL_STATE_LABELS[state]} />;
}
