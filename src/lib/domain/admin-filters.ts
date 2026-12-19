import type { EmailFilter, JobFilter, LeadFilter, ViewingFilter } from "@/lib/db/sqlite";
import {
  EMAIL_STATES, EMAIL_TEMPLATES, JOB_STATES, LEAD_SOURCES, LEAD_STATUSES, VIEWING_STATUSES, WEBHOOK_EVENTS,
  type EmailState, type EmailTemplate, type JobState, type LeadSource, type LeadStatus, type ViewingStatus, type WebhookEvent,
} from "./lead";
import { QUALIFICATION_TIERS, type QualificationTier } from "./qualification";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const pick = <T extends string>(list: readonly T[], v: string): T | undefined => ((list as readonly string[]).includes(v) ? (v as T) : undefined);
const query = (sp: Params) => one(sp.q).trim().slice(0, 80) || undefined;

/** Allow-listed filters from a query string: anything unknown is ignored. */
export function parseLeadFilter(sp: Params): LeadFilter {
  return {
    tier: pick<QualificationTier>(QUALIFICATION_TIERS, one(sp.tier)),
    status: pick<LeadStatus>(LEAD_STATUSES, one(sp.status)),
    source: pick<LeadSource>(LEAD_SOURCES, one(sp.source)),
    q: query(sp),
  };
}

export function parseViewingFilter(sp: Params): ViewingFilter {
  return { status: pick<ViewingStatus>(VIEWING_STATUSES, one(sp.status)), q: query(sp) };
}

export function parseEmailFilter(sp: Params): EmailFilter {
  return { state: pick<EmailState>(EMAIL_STATES, one(sp.state)), template: pick<EmailTemplate>(EMAIL_TEMPLATES, one(sp.template)), q: query(sp) };
}

export function parseJobFilter(sp: Params): JobFilter {
  return { state: pick<JobState>(JOB_STATES, one(sp.state)), eventType: pick<WebhookEvent>(WEBHOOK_EVENTS, one(sp.event)) };
}
