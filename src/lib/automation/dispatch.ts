import { getPropertyById } from "@/data/properties";
import { appUrl } from "@/lib/config";
import type { AutomationJob, JobState, WebhookEvent } from "@/lib/domain/lead";
import type { Repository } from "@/lib/db/sqlite";
import { newNonce, signPayload } from "./sign";

export type AutomationMode = "simulate" | "webhook";

export interface AutomationConfig {
  mode: AutomationMode;
  /** n8n webhook base, e.g. http://127.0.0.1:5678/webhook. Each event type has its own path below it. */
  baseUrl?: string;
  secret?: string;
  timeoutMs: number;
  maxAttempts: number;
  backoffMs: number[];
}

export function readAutomationConfig(env: NodeJS.ProcessEnv = process.env): AutomationConfig {
  return {
    mode: env.AUTOMATION_MODE === "webhook" ? "webhook" : "simulate",
    baseUrl: env.N8N_WEBHOOK_BASE_URL || undefined,
    secret: env.N8N_WEBHOOK_SECRET || undefined,
    timeoutMs: Math.min(Math.max(Number(env.N8N_TIMEOUT_MS) || 8000, 500), 30000),
    maxAttempts: 3,
    backoffMs: [500, 2000],
  };
}

/** One n8n workflow per concern. Paths are fixed; nothing user-supplied ever reaches a URL. */
export const WEBHOOK_PATHS = {
  "lead.captured": "aurel-lead-capture",
  "lead.qualified": "aurel-lead-qualification",
  "viewing.requested": "aurel-viewing-notifications",
  "viewing.confirmed": "aurel-viewing-notifications",
  "viewing.cancelled": "aurel-viewing-notifications",
  "admin.alert": "aurel-admin-notifications",
  "email.send": "aurel-email-delivery",
} as const satisfies Record<WebhookEvent | "email.send", string>;

/**
 * Only a fixed, configured base URL is ever called (never user input). It must
 * be HTTPS; plain http is allowed only for loopback hosts, so traffic to a local
 * n8n never leaves the machine.
 */
export function validateWebhookUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.username || u.password || u.search || u.hash) return null;
  if (u.protocol === "https:") return u;
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";
  if (u.protocol === "http:" && local) return u;
  return null;
}

export function webhookUrl(config: AutomationConfig, event: keyof typeof WEBHOOK_PATHS): URL | null {
  const base = validateWebhookUrl(config.baseUrl);
  if (!base) return null;
  return new URL(`${base.pathname.replace(/\/+$/, "")}/${WEBHOOK_PATHS[event]}`, base);
}

/** A structured n8n reply: `{ ok: true, result: "recorded", duplicate?: true }`. */
export function parseWebhookReply(body: unknown): { result: string; duplicate: boolean } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { ok?: unknown; duplicate?: unknown; result?: unknown };
  if (b.ok !== true) return null;
  if (b.duplicate === true) return { result: "duplicate", duplicate: true };
  if (typeof b.result === "string" && /^[a-z][a-z-]{1,39}$/.test(b.result)) return { result: b.result, duplicate: false };
  return null;
}

/**
 * The minimum data each workflow needs. Phone numbers, notes and free-text
 * preferences are never sent. Only lead capture includes contact details (for
 * a CRM or sheet row); notifications carry references and a dashboard link.
 */
export function buildJobPayload(repo: Repository, job: AutomationJob) {
  const base = { eventId: job.id, eventType: job.eventType, idempotencyKey: job.idempotencyKey, occurredAt: job.createdAt, demo: true };
  const lead = job.leadId ? repo.getLead(job.leadId) : null;
  const viewing = job.viewingId ? repo.getViewing(job.viewingId) : null;
  const dashboard = appUrl();

  switch (job.eventType) {
    case "lead.captured":
      if (!lead) return null;
      return {
        ...base,
        lead: {
          id: lead.id, reference: lead.reference, name: lead.name, email: lead.email, source: lead.source,
          city: lead.city, propertyType: lead.propertyType, budgetUsd: lead.budgetUsd, minBedrooms: lead.minBedrooms,
          timeline: lead.timeline, lifestyle: lead.lifestyle, interestedPropertyIds: lead.interestedPropertyIds,
          marketingConsent: lead.marketingConsent && !lead.unsubscribedAt, createdAt: lead.createdAt,
        },
      };
    case "lead.qualified":
    case "admin.alert":
      if (!lead) return null;
      return {
        ...base,
        lead: { id: lead.id, reference: lead.reference, source: lead.source, tier: lead.tier, score: lead.score, reasons: lead.scoreReasons, timeline: lead.timeline },
        dashboardUrl: `${dashboard}/admin/leads/${lead.id}`,
      };
    case "viewing.requested":
    case "viewing.confirmed":
    case "viewing.cancelled": {
      if (!viewing) return null;
      const vlead = viewing.leadId ? repo.getLead(viewing.leadId) : null;
      return {
        ...base,
        viewing: {
          id: viewing.id, reference: viewing.reference, propertyId: viewing.propertyId,
          propertyName: getPropertyById(viewing.propertyId)?.name ?? viewing.propertyId,
          preferredDate: viewing.preferredDate, timeWindow: viewing.timeWindow, timezone: viewing.timezone, status: viewing.status,
        },
        lead: vlead ? { reference: vlead.reference, tier: vlead.tier } : null,
        dashboardUrl: `${dashboard}/admin/viewings/${viewing.id}`,
      };
    }
  }
}

export interface SignedPost {
  status: number | null;
  json: unknown;
  error?: "timeout" | "network";
  durationMs: number;
}

/** POST a JSON body with HMAC signature, timestamp and single-use nonce. */
export async function signedPost(url: URL, secret: string, body: string, extraHeaders: Record<string, string>, timeoutMs: number, fetchImpl: typeof fetch): Promise<SignedPost> {
  const started = Date.now();
  const ts = Math.floor(started / 1000);
  const nonce = newNonce();
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-aurel-timestamp": String(ts),
        "x-aurel-nonce": nonce,
        "x-aurel-signature": signPayload(secret, ts, nonce, body),
        ...extraHeaders,
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      /* non-JSON body */
    }
    return { status: res.status, json, durationMs: Date.now() - started };
  } catch (e) {
    const name = (e as Error).name;
    return { status: null, json: null, error: name === "TimeoutError" || name === "AbortError" ? "timeout" : "network", durationMs: Date.now() - started };
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface DispatchOutcome {
  state: JobState;
  result?: string | null;
  attempts: number;
  error?: string;
}

/**
 * Process one webhook job. Safe to call repeatedly: the job is claimed
 * atomically, and the n8n workflows deduplicate by idempotency key. The lead
 * or viewing itself is never modified, so an automation failure cannot lose it.
 */
export async function processJob(
  repo: Repository,
  jobId: string,
  config: AutomationConfig = readAutomationConfig(),
  fetchImpl: typeof fetch = fetch,
  opts: { retryable?: JobState[] } = {},
): Promise<DispatchOutcome | null> {
  const claimed = repo.claimJob(jobId, opts.retryable ?? ["pending"]);
  if (!claimed) return null; // already processing or done
  const label = claimed.eventType;

  const finish = (state: JobState, result: string | null, error: string | null, extra: { http?: number | null; ms?: number } = {}) => {
    repo.recordJobAttempt(jobId, state, result, error);
    repo.logRun({ kind: "webhook", refId: jobId, label, outcome: state, httpStatus: extra.http ?? null, durationMs: extra.ms ?? null, detail: error ?? result });
    return { state, result, attempts: repo.getJob(jobId)!.attempts, error: error ?? undefined };
  };

  if (config.mode === "simulate") return finish("simulated", null, null);

  const url = webhookUrl(config, claimed.eventType);
  if (!url || !config.secret) {
    return finish("failed", null, !url ? "N8N_WEBHOOK_BASE_URL missing or not allowed (https required; http only for localhost)" : "N8N_WEBHOOK_SECRET not configured");
  }
  const payload = buildJobPayload(repo, claimed);
  if (!payload) return finish("failed", null, "The lead or viewing for this event no longer exists");
  const body = JSON.stringify(payload);

  for (let i = 0; i < config.maxAttempts; i++) {
    const r = await signedPost(url, config.secret, body, { "x-aurel-event-id": claimed.id, "idempotency-key": claimed.idempotencyKey }, config.timeoutMs, fetchImpl);
    let outcome: { state: JobState; result: string | null; error: string | null; retry: boolean };
    if (r.error === "timeout") {
      // The receiver may still have acted: do not assume success or retry blindly.
      outcome = { state: "unknown", result: null, error: `No response within ${config.timeoutMs} ms; outcome not verified`, retry: false };
    } else if (r.error === "network") {
      outcome = { state: "failed", result: null, error: "Could not reach n8n (is it running?)", retry: true };
    } else {
      const reply = r.status! >= 200 && r.status! < 300 ? parseWebhookReply(r.json) : null;
      if (reply) outcome = { state: reply.duplicate ? "duplicate" : "delivered", result: reply.result, error: null, retry: false };
      else if (r.status! < 300) outcome = { state: "failed", result: null, error: "n8n replied without a recognised result", retry: false };
      else if (r.status! >= 500 || r.status === 429) outcome = { state: "failed", result: null, error: `n8n returned HTTP ${r.status}`, retry: true };
      else outcome = { state: "failed", result: null, error: `n8n rejected the request (HTTP ${r.status})`, retry: false };
    }

    if (!outcome.retry || i === config.maxAttempts - 1) return finish(outcome.state, outcome.result, outcome.error, { http: r.status, ms: r.durationMs });
    // Keep the claim, count and log the attempt, back off and try again.
    repo.countJobRetry(jobId, outcome.error);
    repo.logRun({ kind: "webhook", refId: jobId, label, outcome: "retrying", httpStatus: r.status, durationMs: r.durationMs, detail: outcome.error });
    await sleep(config.backoffMs[Math.min(i, config.backoffMs.length - 1)]);
  }
  return null;
}
