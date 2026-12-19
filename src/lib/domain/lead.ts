import type { LifestyleTag } from "./lifestyle";
import type { QualificationTier, Timeline } from "./qualification";

// ---------------------------------------------------------------------------
// Buyer leads (captured by the concierge or created from a viewing request)
// ---------------------------------------------------------------------------

export const LEAD_STATUSES = ["new", "in_review", "contacted", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  in_review: "In review",
  contacted: "Contacted",
  closed: "Closed",
};

export const LEAD_SOURCES = ["concierge", "viewing"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];
export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = { concierge: "AI concierge", viewing: "Viewing request" };

export interface Lead {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  propertyType: string | null;
  budgetUsd: number | null;
  minBedrooms: number | null;
  timeline: Timeline | null;
  lifestyle: LifestyleTag[];
  interestedPropertyIds: string[];
  source: LeadSource;
  tier: QualificationTier;
  score: number;
  scoreReasons: { label: string; points: number }[];
  status: LeadStatus;
  contactConsentAt: string;
  marketingConsent: boolean;
  marketingConsentAt: string | null;
  unsubscribedAt: string | null;
  unsubscribeToken: string;
  followUpSentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Viewing requests
// ---------------------------------------------------------------------------

/** A request is never an appointment until an admin confirms it. */
export const VIEWING_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export type ViewingStatus = (typeof VIEWING_STATUSES)[number];
export const VIEWING_STATUS_LABELS: Record<ViewingStatus, string> = {
  pending: "Pending confirmation",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

export interface ViewingRequest {
  id: string;
  reference: string;
  leadId: string | null;
  propertyId: string;
  name: string;
  email: string;
  phone: string | null;
  budgetUsd: number | null;
  preferences: string | null;
  preferredDate: string;
  timeWindow: string;
  timezone: string;
  notes: string | null;
  status: ViewingStatus;
  statusNote: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  submissionKey: string;
  consentAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface Receipt {
  reference: string;
  propertyId: string;
  propertyName: string;
  preferredDate: string;
  timeWindow: string;
  status: ViewingStatus;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Automation: signed webhooks to n8n
// ---------------------------------------------------------------------------

export const WEBHOOK_EVENTS = ["lead.captured", "lead.qualified", "viewing.requested", "viewing.confirmed", "viewing.cancelled", "admin.alert"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/**
 * Webhook job states, labelled honestly:
 *  pending    – queued, not yet attempted
 *  processing – a dispatch attempt is in flight
 *  simulated  – AUTOMATION_MODE=simulate: logged locally, nothing sent
 *  delivered  – n8n verified the signature and reported a result (see `result`)
 *  duplicate  – n8n reported it had already processed this event
 *  failed     – dispatch failed (see safe error); retry available
 *  unknown    – the webhook timed out; outcome not verified
 */
export const JOB_STATES = ["pending", "processing", "simulated", "delivered", "duplicate", "failed", "unknown"] as const;
export type JobState = (typeof JOB_STATES)[number];
export const JOB_STATE_LABELS: Record<JobState, string> = {
  pending: "Pending",
  processing: "Processing",
  simulated: "Simulated (n8n off)",
  delivered: "Delivered to n8n",
  duplicate: "Already processed",
  failed: "Failed",
  unknown: "Unknown (timed out)",
};

export interface AutomationJob {
  id: string;
  eventType: WebhookEvent;
  leadId: string | null;
  viewingId: string | null;
  idempotencyKey: string;
  state: JobState;
  result: string | null;
  attempts: number;
  lastErrorSafe: string | null;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------

export const EMAIL_TEMPLATES = ["welcome", "viewing-ack", "viewing-confirmed", "viewing-cancelled", "recommendations", "follow-up", "admin-viewing-request"] as const;
export type EmailTemplate = (typeof EMAIL_TEMPLATES)[number];
export const EMAIL_TEMPLATE_LABELS: Record<EmailTemplate, string> = {
  welcome: "Welcome",
  "viewing-ack": "Viewing request received",
  "viewing-confirmed": "Viewing confirmed",
  "viewing-cancelled": "Viewing cancelled",
  recommendations: "Personalized recommendations",
  "follow-up": "Follow-up reminder",
  "admin-viewing-request": "Admin: new viewing request",
};
export type EmailCategory = "transactional" | "marketing" | "internal";

/**
 *  mocked    – delivered to the local mock outbox (EMAIL_TRANSPORT=mock); nothing left the machine
 *  sent      – the SMTP server (or n8n) accepted the message
 *  previewed – n8n built the message in preview mode and did not send it
 *  blocked   – the demo safety guard stopped it (recipient not the configured test inbox)
 *  skipped   – not sent on purpose (no marketing consent, or the buyer unsubscribed)
 */
export const EMAIL_STATES = ["pending", "processing", "mocked", "sent", "previewed", "blocked", "skipped", "failed", "unknown"] as const;
export type EmailState = (typeof EMAIL_STATES)[number];
export const EMAIL_STATE_LABELS: Record<EmailState, string> = {
  pending: "Pending",
  processing: "Sending",
  mocked: "Mock outbox (not sent)",
  sent: "Sent",
  previewed: "Previewed by n8n (not sent)",
  blocked: "Blocked by demo guard",
  skipped: "Skipped (no consent)",
  failed: "Failed",
  unknown: "Unknown (timed out)",
};

export interface EmailMessage {
  id: string;
  template: EmailTemplate;
  category: EmailCategory;
  leadId: string | null;
  viewingId: string | null;
  toAddress: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
  state: EmailState;
  transport: "mock" | "smtp" | "n8n" | null;
  providerMessageId: string | null;
  attempts: number;
  lastErrorSafe: string | null;
  createdAt: string;
  updatedAt: string;
  deliveredAt: string | null;
}

export interface AutomationRun {
  id: number;
  kind: "webhook" | "email" | "follow-up-sweep";
  refId: string | null;
  label: string;
  outcome: string;
  httpStatus: number | null;
  durationMs: number | null;
  detailSafe: string | null;
  createdAt: string;
}

/** States that mean "something went wrong and needs attention". */
export const FAILED_JOB_STATES: JobState[] = ["failed", "unknown"];
export const FAILED_EMAIL_STATES: EmailState[] = ["failed", "unknown"];
