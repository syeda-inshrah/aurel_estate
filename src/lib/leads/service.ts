import { getPropertyById, type Property } from "@/data/properties";
import { matchPartial, type Preferences } from "@/lib/concierge/matcher";
import { appUrl, followUpDelayDays, readEmailConfig } from "@/lib/config";
import type { LeadCaptureInput } from "@/lib/domain/lead-capture";
import type { EmailTemplate, Lead, ViewingRequest } from "@/lib/domain/lead";
import type { LifestyleTag } from "@/lib/domain/lifestyle";
import { qualifyLead, type Timeline } from "@/lib/domain/qualification";
import type { ViewingInput } from "@/lib/domain/viewing";
import { newCode, newUnsubscribeToken } from "@/lib/db/migrate-helpers";
import type { EmailRecord, Repository } from "@/lib/db/sqlite";
import {
  adminViewingRequestEmail, followUpEmail, recommendationsEmail, viewingAckEmail, viewingCancelledEmail, viewingConfirmedEmail, welcomeEmail,
  type Ctx, type RenderedEmail,
} from "@/lib/email/templates";

/** Ids of work queued by an operation, to be dispatched after the transaction commits. */
export interface Queued {
  emailIds: string[];
  jobIds: string[];
}
const emptyQueue = (): Queued => ({ emailIds: [], jobIds: [] });

const ctxFor = (lead?: Lead | null, marketing = false): Ctx => ({
  appUrl: appUrl(),
  unsubscribeUrl: marketing && lead ? `${appUrl()}/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}` : undefined,
});

function queueEmail(repo: Repository, q: Queued, template: EmailTemplate, rendered: RenderedEmail, rec: Omit<EmailRecord, "template" | "subject" | "html" | "text">) {
  const e = repo.enqueueEmail({ ...rec, template, subject: rendered.subject, html: rendered.html, text: rendered.text });
  if (e && e.state === "pending") q.emailIds.push(e.id);
}

function queueJob(repo: Repository, q: Queued, ...args: Parameters<Repository["enqueueJob"]>) {
  const j = repo.enqueueJob(...args);
  if (j) q.jobIds.push(j.id);
}

const leadPrefs = (l: Lead): Preferences => ({
  city: (l.city as Preferences["city"]) ?? undefined,
  maxBudget: l.budgetUsd ?? undefined,
  minBedrooms: l.minBedrooms ?? undefined,
  type: (l.propertyType as Preferences["type"]) ?? undefined,
});

/** Homes that meet every stated preference, best lifestyle fit first. Never invented. */
export function recommendationsFor(lead: Lead) {
  return matchPartial(leadPrefs(lead), lead.lifestyle as LifestyleTag[]);
}

/** Recompute and store the qualification. Queues lead.qualified (and a Hot alert) when the tier changes. */
function requalify(repo: Repository, lead: Lead, q: Queued, previousTier: Lead["tier"] | null): Lead {
  const viewingRequested = repo.listViewings({ leadId: lead.id }).length > 0;
  const result = qualifyLead({
    timeline: lead.timeline,
    viewingRequested,
    budgetUsd: lead.budgetUsd,
    matchingHomes: lead.budgetUsd ? recommendationsFor(lead).length : 0,
    phoneProvided: Boolean(lead.phone),
  });
  const updated = repo.updateLead(lead.id, { tier: result.tier, score: result.score, scoreReasons: result.reasons })!;
  if (previousTier !== updated.tier) {
    queueJob(repo, q, "lead.qualified", `lead.qualified:${lead.id}:${updated.tier}`, { leadId: lead.id });
    if (updated.tier === "hot") queueJob(repo, q, "admin.alert", `admin.alert:hot:${lead.id}`, { leadId: lead.id });
  }
  return updated;
}

interface LeadData {
  name: string;
  email: string;
  phone?: string;
  prefs?: Preferences;
  timeline?: Timeline;
  lifestyle?: LifestyleTag[];
  interestedPropertyIds?: string[];
  marketingConsent: boolean;
  source: Lead["source"];
}

/**
 * Create a lead, or merge into the existing lead with the same email.
 * Stated values overwrite older ones; lists are unioned. Marketing consent is
 * only ever granted by an explicit opt-in, and is withdrawn by unsubscribing.
 */
function upsertLead(repo: Repository, d: LeadData, at: string): { lead: Lead; created: boolean; previousTier: Lead["tier"] | null } {
  const existing = repo.getLeadByEmail(d.email);
  const optIn = d.marketingConsent;
  if (!existing) {
    const lead = repo.insertLead({
      reference: newCode("AEL-"), name: d.name, email: d.email, phone: d.phone ?? null,
      city: d.prefs?.city ?? null, propertyType: d.prefs?.type ?? null, budgetUsd: d.prefs?.maxBudget ?? null, minBedrooms: d.prefs?.minBedrooms ?? null,
      timeline: d.timeline ?? null, lifestyle: d.lifestyle ?? [], interestedPropertyIds: d.interestedPropertyIds ?? [], source: d.source,
      tier: "cold", score: 0, scoreReasons: [], contactConsentAt: at, marketingConsent: optIn, marketingConsentAt: optIn ? at : null,
      unsubscribeToken: newUnsubscribeToken(),
    }, at);
    return { lead, created: true, previousTier: null };
  }
  const lead = repo.updateLead(existing.id, {
    name: d.name,
    phone: d.phone ?? existing.phone,
    city: d.prefs?.city ?? existing.city,
    propertyType: d.prefs?.type ?? existing.propertyType,
    budgetUsd: d.prefs?.maxBudget ?? existing.budgetUsd,
    minBedrooms: d.prefs?.minBedrooms ?? existing.minBedrooms,
    timeline: d.timeline ?? existing.timeline,
    lifestyle: [...new Set([...existing.lifestyle, ...(d.lifestyle ?? [])])],
    interestedPropertyIds: [...new Set([...existing.interestedPropertyIds, ...(d.interestedPropertyIds ?? [])])].slice(0, 6),
    ...(optIn ? { marketingConsent: true, marketingConsentAt: at, unsubscribedAt: null } : {}),
  }, at)!;
  return { lead, created: false, previousTier: existing.tier };
}

// ---------------------------------------------------------------------------
// Concierge lead capture
// ---------------------------------------------------------------------------

export function captureLead(repo: Repository, input: LeadCaptureInput, now = new Date()): { lead: Lead; created: boolean; duplicate: boolean; queued: Queued } {
  const q = emptyQueue();
  const at = now.toISOString();
  return repo.tx(() => {
    const replay = repo.getLeadBySubmission(input.submissionKey);
    if (replay) return { lead: replay, created: false, duplicate: true, queued: q };

    const { lead: saved, created, previousTier } = upsertLead(repo, {
      name: input.name, email: input.email, phone: input.phone, prefs: input.prefs, timeline: input.timeline, lifestyle: input.lifestyle,
      interestedPropertyIds: input.interestedPropertyIds, marketingConsent: input.marketingConsent, source: "concierge",
    }, at);
    repo.recordLeadSubmission(input.submissionKey, saved.id, at);
    const lead = requalify(repo, saved, q, previousTier);
    const picks = recommendationsFor(lead);

    // lead.captured is an upsert for the CRM/sheet: a returning buyer's new details are sent too.
    queueJob(repo, q, "lead.captured", created ? `lead.captured:${lead.id}` : `lead.captured:${lead.id}:${input.submissionKey}`, { leadId: lead.id });
    if (created) {
      queueEmail(repo, q, "welcome", welcomeEmail(ctxFor(lead), lead, picks.map((m) => m.property)), {
        category: "transactional", leadId: lead.id, viewingId: null, toAddress: lead.email, idempotencyKey: `welcome:${lead.id}`,
      });
    }
    // Personalized recommendations are marketing: only with an explicit opt-in.
    if (lead.marketingConsent && !lead.unsubscribedAt && picks.length) {
      queueEmail(repo, q, "recommendations", recommendationsEmail(ctxFor(lead, true), lead, picks.slice(0, 3).map((m) => ({ home: m.property, reasons: m.reasons }))), {
        category: "marketing", leadId: lead.id, viewingId: null, toAddress: lead.email, idempotencyKey: `recommendations:${lead.id}:${input.submissionKey}`,
      });
    }
    return { lead, created, duplicate: false, queued: q };
  });
}

// ---------------------------------------------------------------------------
// Viewing requests
// ---------------------------------------------------------------------------

export type ViewingSubmitResult =
  | { viewing: ViewingRequest; duplicate: false; queued: Queued }
  | { viewing: ViewingRequest; duplicate: "submission" | "open-request"; queued: Queued };

export function submitViewing(repo: Repository, input: ViewingInput, now = new Date()): ViewingSubmitResult {
  const q = emptyQueue();
  const at = now.toISOString();
  return repo.tx(() => {
    const replay = repo.getViewingBySubmission(input.submissionKey);
    if (replay) return { viewing: replay, duplicate: "submission" as const, queued: q };
    // One open request per buyer per home: a second one returns the first.
    const open = repo.findOpenViewing(input.email, input.propertyId);
    if (open) return { viewing: open, duplicate: "open-request" as const, queued: q };

    const { lead: saved, created, previousTier } = upsertLead(repo, {
      name: input.name, email: input.email, phone: input.phone,
      prefs: input.budgetUsd ? { maxBudget: input.budgetUsd } : undefined,
      timeline: input.timeline, interestedPropertyIds: [input.propertyId], marketingConsent: input.marketingConsent ?? false, source: "viewing",
    }, at);
    const viewing = repo.insertViewing({
      reference: newCode("AER-"), leadId: saved.id, propertyId: input.propertyId, name: input.name, email: input.email, phone: input.phone ?? null,
      budgetUsd: input.budgetUsd ?? null, preferences: input.preferences ?? null, preferredDate: input.preferredDate, timeWindow: input.timeWindow,
      notes: input.notes ?? null, submissionKey: input.submissionKey, consentAt: at,
    }, at);
    const lead = requalify(repo, saved, q, previousTier);
    const home = getPropertyById(viewing.propertyId)!;

    if (created) queueJob(repo, q, "lead.captured", `lead.captured:${lead.id}`, { leadId: lead.id });
    queueJob(repo, q, "viewing.requested", `viewing.requested:${viewing.id}`, { viewingId: viewing.id });
    queueEmail(repo, q, "viewing-ack", viewingAckEmail(ctxFor(lead), viewing, home), {
      category: "transactional", leadId: lead.id, viewingId: viewing.id, toAddress: viewing.email, idempotencyKey: `viewing-ack:${viewing.id}`,
    });
    queueEmail(repo, q, "admin-viewing-request", adminViewingRequestEmail(ctxFor(), viewing, home, lead), {
      category: "internal", leadId: null, viewingId: viewing.id, toAddress: readEmailConfig().adminNotifyTo, idempotencyKey: `admin-viewing-request:${viewing.id}`,
    });
    return { viewing, duplicate: false as const, queued: q };
  });
}

export type ViewingAction = "confirm" | "cancel";

/**
 * Admin decision on a viewing request. Only pending → confirmed, and pending or
 * confirmed → cancelled, are allowed. The buyer is emailed once per decision.
 */
export function decideViewing(repo: Repository, id: string, action: ViewingAction, note: string | null, now = new Date()): { viewing: ViewingRequest; queued: Queued } | { error: string; status: number } {
  const q = emptyQueue();
  return repo.tx(() => {
    const current = repo.getViewing(id);
    if (!current) return { error: "Viewing request not found", status: 404 };
    const viewing =
      action === "confirm"
        ? repo.transitionViewing(id, ["pending"], "confirmed", note, now.toISOString())
        : repo.transitionViewing(id, ["pending", "confirmed"], "cancelled", note, now.toISOString());
    if (!viewing) return { error: `A ${current.status} request cannot be ${action === "confirm" ? "confirmed" : "cancelled"}.`, status: 409 };

    const home = getPropertyById(viewing.propertyId) as Property;
    const lead = viewing.leadId ? repo.getLead(viewing.leadId) : null;
    const event = action === "confirm" ? "viewing.confirmed" : "viewing.cancelled";
    queueJob(repo, q, event, `${event}:${viewing.id}`, { viewingId: viewing.id });
    const template = action === "confirm" ? "viewing-confirmed" : "viewing-cancelled";
    queueEmail(repo, q, template, (action === "confirm" ? viewingConfirmedEmail : viewingCancelledEmail)(ctxFor(lead), viewing, home), {
      category: "transactional", leadId: lead?.id ?? null, viewingId: viewing.id, toAddress: viewing.email, idempotencyKey: `${template}:${viewing.id}`,
    });
    return { viewing, queued: q };
  });
}

// ---------------------------------------------------------------------------
// Consent: unsubscribe and follow-ups
// ---------------------------------------------------------------------------

export function unsubscribe(repo: Repository, token: string, now = new Date()): { ok: boolean; alreadyUnsubscribed?: boolean } {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { ok: false };
  return repo.tx(() => {
    const lead = repo.getLeadByUnsubscribeToken(token);
    if (!lead) return { ok: false };
    if (lead.unsubscribedAt) return { ok: true, alreadyUnsubscribed: true };
    repo.updateLead(lead.id, { marketingConsent: false, unsubscribedAt: now.toISOString() }, now.toISOString());
    repo.skipPendingMarketing(lead.id, now.toISOString());
    return { ok: true };
  });
}

/**
 * Queue the single follow-up reminder for leads that opted in to follow-ups,
 * have not unsubscribed, are not closed, have no viewing request yet, and were
 * captured at least FOLLOW_UP_DELAY_DAYS ago. Each lead gets at most one.
 */
export function queueDueFollowUps(repo: Repository, now = new Date()): { leadIds: string[]; queued: Queued } {
  const q = emptyQueue();
  const cutoff = new Date(now.getTime() - followUpDelayDays() * 86_400_000).toISOString();
  return repo.tx(() => {
    const due = (
      repo.db
        .prepare(
          `SELECT id FROM leads WHERE marketing_consent = 1 AND unsubscribed_at IS NULL AND follow_up_sent_at IS NULL AND status != 'closed'
             AND created_at <= ? AND NOT EXISTS (SELECT 1 FROM viewing_requests v WHERE v.lead_id = leads.id) LIMIT 100`,
        )
        .all(cutoff) as { id: string }[]
    ).map((r) => repo.getLead(r.id)!);
    for (const lead of due) {
      const picks = recommendationsFor(lead).map((m) => m.property);
      queueEmail(repo, q, "follow-up", followUpEmail(ctxFor(lead, true), lead, picks), {
        category: "marketing", leadId: lead.id, viewingId: null, toAddress: lead.email, idempotencyKey: `follow-up:${lead.id}`,
      });
      repo.updateLead(lead.id, { followUpSentAt: now.toISOString() }, now.toISOString());
    }
    return { leadIds: due.map((l) => l.id), queued: q };
  });
}
