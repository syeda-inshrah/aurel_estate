import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PROPERTIES } from "@/data/properties";
import type {
  AutomationJob, AutomationRun, EmailCategory, EmailMessage, EmailState, EmailTemplate, JobState, Lead, LeadSource, LeadStatus,
  ViewingRequest, ViewingStatus, WebhookEvent,
} from "@/lib/domain/lead";
import type { QualificationTier } from "@/lib/domain/qualification";
import { MIGRATIONS } from "./migrations";

export type DB = Database.Database;

export function resolveDbPath(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(/*turbopackIgnore: true*/ env.DATABASE_PATH || path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "aurel.local.db"));
}

/** Open (creating if needed) a database file, apply migrations and the property seed. */
export function openDatabase(file: string): DB {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  // DELETE journal mode: WAL's shared memory is unreliable on WSL/Windows-mounted drives.
  db.pragma("journal_mode = DELETE");
  migrate(db);
  seedProperties(db);
  return db;
}

export function migrate(db: DB) {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)");
  const applied = new Set((db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map((r) => r.version));
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      m.run?.(db);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(m.version, m.name, new Date().toISOString());
    })();
  }
}

/** Upsert the six seeded demo homes from the authoritative catalogue module. */
export function seedProperties(db: DB) {
  const stmt = db.prepare(`
    INSERT INTO properties (id, slug, name, city, type, price_usd, bedrooms, bathrooms, area_sqft, description, amenities, image_paths, featured)
    VALUES (@id, @slug, @name, @city, @type, @priceUsd, @bedrooms, @bathrooms, @areaSqft, @description, @amenities, @imagePaths, @featured)
    ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name=excluded.name, city=excluded.city, type=excluded.type,
      price_usd=excluded.price_usd, bedrooms=excluded.bedrooms, bathrooms=excluded.bathrooms, area_sqft=excluded.area_sqft,
      description=excluded.description, amenities=excluded.amenities, image_paths=excluded.image_paths, featured=excluded.featured`);
  db.transaction(() => {
    for (const p of PROPERTIES) {
      stmt.run({
        ...p,
        description: p.description.join("\n\n"),
        amenities: JSON.stringify(p.amenities),
        imagePaths: JSON.stringify(p.images.map((i) => i.src)),
        featured: p.featured ? 1 : 0,
      });
    }
  })();
}

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;
const json = <T>(v: unknown, fallback: T): T => {
  try {
    return v ? (JSON.parse(String(v)) as T) : fallback;
  } catch {
    return fallback;
  }
};

const toLead = (r: Row): Lead => ({
  id: r.id as string, reference: r.reference as string, name: r.name as string, email: r.email as string,
  phone: (r.phone as string) ?? null, city: (r.city as string) ?? null, propertyType: (r.property_type as string) ?? null,
  budgetUsd: (r.budget_usd as number) ?? null, minBedrooms: (r.min_bedrooms as number) ?? null,
  timeline: (r.timeline as Lead["timeline"]) ?? null, lifestyle: json(r.lifestyle, []), interestedPropertyIds: json(r.interested_property_ids, []),
  source: r.source as LeadSource, tier: r.tier as QualificationTier, score: r.score as number, scoreReasons: json(r.score_reasons, []),
  status: r.status as LeadStatus, contactConsentAt: r.contact_consent_at as string, marketingConsent: r.marketing_consent === 1,
  marketingConsentAt: (r.marketing_consent_at as string) ?? null, unsubscribedAt: (r.unsubscribed_at as string) ?? null,
  unsubscribeToken: r.unsubscribe_token as string, followUpSentAt: (r.follow_up_sent_at as string) ?? null,
  createdAt: r.created_at as string, updatedAt: r.updated_at as string,
});

const toViewing = (r: Row): ViewingRequest => ({
  id: r.id as string, reference: r.reference as string, leadId: (r.lead_id as string) ?? null, propertyId: r.property_id as string,
  name: r.name as string, email: r.email as string, phone: (r.phone as string) ?? null, budgetUsd: (r.budget_usd as number) ?? null,
  preferences: (r.preferences as string) ?? null, preferredDate: r.preferred_date as string, timeWindow: r.time_window as string,
  timezone: r.timezone as string, notes: (r.notes as string) ?? null, status: r.status as ViewingStatus, statusNote: (r.status_note as string) ?? null,
  confirmedAt: (r.confirmed_at as string) ?? null, cancelledAt: (r.cancelled_at as string) ?? null, submissionKey: r.submission_key as string,
  consentAt: r.consent_at as string, createdAt: r.created_at as string, updatedAt: r.updated_at as string,
});

const toJob = (r: Row): AutomationJob => ({
  id: r.id as string, eventType: r.event_type as WebhookEvent, leadId: (r.lead_id as string) ?? null, viewingId: (r.viewing_id as string) ?? null,
  idempotencyKey: r.idempotency_key as string, state: r.state as JobState, result: (r.result as string) ?? null, attempts: r.attempts as number,
  lastErrorSafe: (r.last_error_safe as string) ?? null, createdAt: r.created_at as string, updatedAt: r.updated_at as string,
});

const toEmail = (r: Row): EmailMessage => ({
  id: r.id as string, template: r.template as EmailTemplate, category: r.category as EmailCategory, leadId: (r.lead_id as string) ?? null,
  viewingId: (r.viewing_id as string) ?? null, toAddress: r.to_address as string, subject: r.subject as string, html: r.html as string,
  text: r.text as string, idempotencyKey: r.idempotency_key as string, state: r.state as EmailState,
  transport: (r.transport as EmailMessage["transport"]) ?? null, providerMessageId: (r.provider_message_id as string) ?? null,
  attempts: r.attempts as number, lastErrorSafe: (r.last_error_safe as string) ?? null, createdAt: r.created_at as string,
  updatedAt: r.updated_at as string, deliveredAt: (r.delivered_at as string) ?? null,
});

const toRun = (r: Row): AutomationRun => ({
  id: r.id as number, kind: r.kind as AutomationRun["kind"], refId: (r.ref_id as string) ?? null, label: r.label as string,
  outcome: r.outcome as string, httpStatus: (r.http_status as number) ?? null, durationMs: (r.duration_ms as number) ?? null,
  detailSafe: (r.detail_safe as string) ?? null, createdAt: r.created_at as string,
});

/** Escape a user search term for a LIKE pattern (used with ESCAPE '\'). */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
const clip = (s: string | null | undefined, n = 200) => (s ? s.slice(0, n) : null);

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export interface LeadRecord {
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  propertyType: string | null;
  budgetUsd: number | null;
  minBedrooms: number | null;
  timeline: string | null;
  lifestyle: string[];
  interestedPropertyIds: string[];
  source: LeadSource;
  tier: QualificationTier;
  score: number;
  scoreReasons: { label: string; points: number }[];
  contactConsentAt: string;
  marketingConsent: boolean;
  marketingConsentAt: string | null;
  unsubscribeToken: string;
}

export interface ViewingRecord {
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
  notes: string | null;
  submissionKey: string;
  consentAt: string;
}

export interface EmailRecord {
  template: EmailTemplate;
  category: EmailCategory;
  leadId: string | null;
  viewingId: string | null;
  toAddress: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
  /** Pre-set state, e.g. "skipped" when there is no consent to send. */
  state?: EmailState;
  lastErrorSafe?: string | null;
}

export interface LeadFilter { tier?: QualificationTier; status?: LeadStatus; source?: LeadSource; q?: string }
export interface ViewingFilter { status?: ViewingStatus; q?: string; leadId?: string }
export interface JobFilter { state?: JobState; eventType?: WebhookEvent; limit?: number }
export interface EmailFilter { state?: EmailState; template?: EmailTemplate; q?: string; limit?: number }

const LEAD_UPDATABLE = {
  name: "name", phone: "phone", city: "city", propertyType: "property_type", budgetUsd: "budget_usd", minBedrooms: "min_bedrooms",
  timeline: "timeline", tier: "tier", score: "score", status: "status", marketingConsentAt: "marketing_consent_at",
  unsubscribedAt: "unsubscribed_at", followUpSentAt: "follow_up_sent_at", source: "source",
} as const;
export type LeadPatch = Partial<Record<keyof typeof LEAD_UPDATABLE, string | number | null>> & {
  lifestyle?: string[];
  interestedPropertyIds?: string[];
  scoreReasons?: { label: string; points: number }[];
  marketingConsent?: boolean;
};

/**
 * Repository over one SQLite connection. All SQL is parameterised, and every
 * dynamic column name comes from a fixed allow-list. The same interface is what
 * a hosted (e.g. Supabase/Postgres) adapter would implement.
 */
export function createRepository(db: DB) {
  const now = () => new Date().toISOString();

  const repo = {
    db,
    /** Run several writes atomically (better-sqlite3 transactions are synchronous). */
    tx<T>(fn: () => T): T {
      return db.transaction(fn)();
    },

    // -- leads ---------------------------------------------------------------
    getLead(id: string): Lead | null {
      const r = db.prepare("SELECT * FROM leads WHERE id = ?").get(id) as Row | undefined;
      return r ? toLead(r) : null;
    },
    getLeadByEmail(email: string): Lead | null {
      const r = db.prepare("SELECT * FROM leads WHERE email = ?").get(email.toLowerCase()) as Row | undefined;
      return r ? toLead(r) : null;
    },
    getLeadByUnsubscribeToken(token: string): Lead | null {
      const r = db.prepare("SELECT * FROM leads WHERE unsubscribe_token = ?").get(token) as Row | undefined;
      return r ? toLead(r) : null;
    },
    getLeadBySubmission(key: string): Lead | null {
      const r = db.prepare("SELECT l.* FROM lead_submissions s JOIN leads l ON l.id = s.lead_id WHERE s.submission_key = ?").get(key) as Row | undefined;
      return r ? toLead(r) : null;
    },
    recordLeadSubmission(key: string, leadId: string, at = now()) {
      db.prepare("INSERT OR IGNORE INTO lead_submissions (submission_key, lead_id, created_at) VALUES (?, ?, ?)").run(key, leadId, at);
    },
    insertLead(rec: LeadRecord, at = now()): Lead {
      const id = randomUUID();
      db.prepare(
        `INSERT INTO leads (id, reference, name, email, phone, city, property_type, budget_usd, min_bedrooms, timeline, lifestyle,
           interested_property_ids, source, tier, score, score_reasons, status, contact_consent_at, marketing_consent, marketing_consent_at,
           unsubscribe_token, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?, ?, ?, ?, ?)`,
      ).run(id, rec.reference, rec.name, rec.email.toLowerCase(), rec.phone, rec.city, rec.propertyType, rec.budgetUsd, rec.minBedrooms,
        rec.timeline, JSON.stringify(rec.lifestyle), JSON.stringify(rec.interestedPropertyIds), rec.source, rec.tier, rec.score,
        JSON.stringify(rec.scoreReasons), rec.contactConsentAt, rec.marketingConsent ? 1 : 0, rec.marketingConsentAt, rec.unsubscribeToken, at, at);
      return repo.getLead(id)!;
    },
    updateLead(id: string, patch: LeadPatch, at = now()): Lead | null {
      const sets: string[] = [];
      const args: unknown[] = [];
      for (const [k, col] of Object.entries(LEAD_UPDATABLE)) {
        if (k in patch) {
          sets.push(`${col} = ?`);
          args.push((patch as Record<string, unknown>)[k] ?? null);
        }
      }
      if (patch.lifestyle) { sets.push("lifestyle = ?"); args.push(JSON.stringify(patch.lifestyle)); }
      if (patch.interestedPropertyIds) { sets.push("interested_property_ids = ?"); args.push(JSON.stringify(patch.interestedPropertyIds)); }
      if (patch.scoreReasons) { sets.push("score_reasons = ?"); args.push(JSON.stringify(patch.scoreReasons)); }
      if (patch.marketingConsent !== undefined) { sets.push("marketing_consent = ?"); args.push(patch.marketingConsent ? 1 : 0); }
      if (!sets.length) return repo.getLead(id);
      const info = db.prepare(`UPDATE leads SET ${sets.join(", ")}, updated_at = ? WHERE id = ?`).run(...args, at, id);
      return info.changes ? repo.getLead(id) : null;
    },
    listLeads(f: LeadFilter = {}): Lead[] {
      const where: string[] = [];
      const args: unknown[] = [];
      if (f.tier) { where.push("tier = ?"); args.push(f.tier); }
      if (f.status) { where.push("status = ?"); args.push(f.status); }
      if (f.source) { where.push("source = ?"); args.push(f.source); }
      if (f.q) {
        const like = likePattern(f.q);
        where.push("(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR reference LIKE ? ESCAPE '\\' OR city LIKE ? ESCAPE '\\')");
        args.push(like, like, like, like);
      }
      const sql = `SELECT * FROM leads ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 500`;
      return (db.prepare(sql).all(...args) as Row[]).map(toLead);
    },

    // -- viewing requests -----------------------------------------------------
    getViewing(id: string): ViewingRequest | null {
      const r = db.prepare("SELECT * FROM viewing_requests WHERE id = ?").get(id) as Row | undefined;
      return r ? toViewing(r) : null;
    },
    getViewingBySubmission(key: string): ViewingRequest | null {
      const r = db.prepare("SELECT * FROM viewing_requests WHERE submission_key = ?").get(key) as Row | undefined;
      return r ? toViewing(r) : null;
    },
    /** An open (pending or confirmed) request for the same home from the same email. */
    findOpenViewing(email: string, propertyId: string): ViewingRequest | null {
      const r = db
        .prepare("SELECT * FROM viewing_requests WHERE email = ? AND property_id = ? AND status IN ('pending','confirmed') ORDER BY created_at DESC LIMIT 1")
        .get(email.toLowerCase(), propertyId) as Row | undefined;
      return r ? toViewing(r) : null;
    },
    insertViewing(rec: ViewingRecord, at = now()): ViewingRequest {
      const id = randomUUID();
      db.prepare(
        `INSERT INTO viewing_requests (id, reference, lead_id, property_id, name, email, phone, budget_usd, preferences, preferred_date,
           time_window, timezone, notes, status, submission_key, consent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'America/Chicago', ?, 'pending', ?, ?, ?, ?)`,
      ).run(id, rec.reference, rec.leadId, rec.propertyId, rec.name, rec.email.toLowerCase(), rec.phone, rec.budgetUsd, rec.preferences,
        rec.preferredDate, rec.timeWindow, rec.notes, rec.submissionKey, rec.consentAt, at, at);
      return repo.getViewing(id)!;
    },
    /** Guarded status transition. Returns null if the current status does not allow it. */
    transitionViewing(id: string, from: ViewingStatus[], to: ViewingStatus, note: string | null, at = now()): ViewingRequest | null {
      const placeholders = from.map(() => "?").join(",");
      const info = db
        .prepare(
          `UPDATE viewing_requests SET status = ?, status_note = ?, updated_at = ?,
             confirmed_at = CASE WHEN ? = 'confirmed' THEN ? ELSE confirmed_at END,
             cancelled_at = CASE WHEN ? = 'cancelled' THEN ? ELSE cancelled_at END
           WHERE id = ? AND status IN (${placeholders})`,
        )
        .run(to, note, at, to, at, to, at, id, ...from);
      return info.changes ? repo.getViewing(id) : null;
    },
    listViewings(f: ViewingFilter = {}): ViewingRequest[] {
      const where: string[] = [];
      const args: unknown[] = [];
      if (f.status) { where.push("v.status = ?"); args.push(f.status); }
      if (f.leadId) { where.push("v.lead_id = ?"); args.push(f.leadId); }
      if (f.q) {
        const like = likePattern(f.q);
        where.push("(v.name LIKE ? ESCAPE '\\' OR v.email LIKE ? ESCAPE '\\' OR v.reference LIKE ? ESCAPE '\\' OR p.name LIKE ? ESCAPE '\\' OR v.property_id LIKE ? ESCAPE '\\')");
        args.push(like, like, like, like, like);
      }
      const sql = `SELECT v.* FROM viewing_requests v JOIN properties p ON p.id = v.property_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY v.created_at DESC LIMIT 500`;
      return (db.prepare(sql).all(...args) as Row[]).map(toViewing);
    },

    // -- webhook jobs ----------------------------------------------------------
    /** Queue a webhook. The idempotency key makes re-queuing the same event a no-op. */
    enqueueJob(eventType: WebhookEvent, idempotencyKey: string, refs: { leadId?: string | null; viewingId?: string | null }, at = now()): AutomationJob | null {
      const id = randomUUID();
      const info = db
        .prepare(
          `INSERT OR IGNORE INTO automation_jobs (id, event_type, lead_id, viewing_id, idempotency_key, state, attempts, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
        )
        .run(id, eventType, refs.leadId ?? null, refs.viewingId ?? null, idempotencyKey, at, at);
      return info.changes ? repo.getJob(id) : null;
    },
    getJob(id: string): AutomationJob | null {
      const r = db.prepare("SELECT * FROM automation_jobs WHERE id = ?").get(id) as Row | undefined;
      return r ? toJob(r) : null;
    },
    listJobs(f: JobFilter = {}): AutomationJob[] {
      const where: string[] = [];
      const args: unknown[] = [];
      if (f.state) { where.push("state = ?"); args.push(f.state); }
      if (f.eventType) { where.push("event_type = ?"); args.push(f.eventType); }
      const sql = `SELECT * FROM automation_jobs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT ?`;
      return (db.prepare(sql).all(...args, Math.min(f.limit ?? 200, 500)) as Row[]).map(toJob);
    },
    jobsFor(ref: { leadId?: string; viewingId?: string }): AutomationJob[] {
      const sql = ref.leadId
        ? "SELECT * FROM automation_jobs WHERE lead_id = ? OR viewing_id IN (SELECT id FROM viewing_requests WHERE lead_id = ?) ORDER BY created_at"
        : "SELECT * FROM automation_jobs WHERE viewing_id = ? ORDER BY created_at";
      const args = ref.leadId ? [ref.leadId, ref.leadId] : [ref.viewingId];
      return (db.prepare(sql).all(...args) as Row[]).map(toJob);
    },
    /** Atomically claim a job so two workers (or a double click on "retry") cannot dispatch it in parallel. */
    claimJob(id: string, retryable: JobState[], at = now()): AutomationJob | null {
      const placeholders = retryable.map(() => "?").join(",");
      const info = db.prepare(`UPDATE automation_jobs SET state = 'processing', updated_at = ? WHERE id = ? AND state IN (${placeholders})`).run(at, id, ...retryable);
      return info.changes ? repo.getJob(id) : null;
    },
    /** Count one attempt. `final` releases the claim by setting the final state. */
    recordJobAttempt(id: string, state: JobState, result: string | null, error: string | null, at = now()) {
      db.prepare("UPDATE automation_jobs SET state = ?, result = ?, attempts = attempts + 1, last_error_safe = ?, updated_at = ? WHERE id = ?").run(
        state, clip(result, 40), clip(error), at, id);
    },
    /** Count an attempt that will be retried, keeping the claim. */
    countJobRetry(id: string, error: string | null, at = now()) {
      db.prepare("UPDATE automation_jobs SET attempts = attempts + 1, last_error_safe = ?, updated_at = ? WHERE id = ?").run(clip(error), at, id);
    },

    // -- emails -------------------------------------------------------------------
    /** Queue a rendered email. The idempotency key makes re-queuing the same message a no-op. */
    enqueueEmail(rec: EmailRecord, at = now()): EmailMessage | null {
      const id = randomUUID();
      const info = db
        .prepare(
          `INSERT OR IGNORE INTO emails (id, template, category, lead_id, viewing_id, to_address, subject, html, text, idempotency_key, state,
             attempts, last_error_safe, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        )
        .run(id, rec.template, rec.category, rec.leadId, rec.viewingId, rec.toAddress, rec.subject.slice(0, 200), rec.html, rec.text,
          rec.idempotencyKey, rec.state ?? "pending", clip(rec.lastErrorSafe ?? null), at, at);
      return info.changes ? repo.getEmail(id) : null;
    },
    getEmail(id: string): EmailMessage | null {
      const r = db.prepare("SELECT * FROM emails WHERE id = ?").get(id) as Row | undefined;
      return r ? toEmail(r) : null;
    },
    listEmails(f: EmailFilter = {}): EmailMessage[] {
      const where: string[] = [];
      const args: unknown[] = [];
      if (f.state) { where.push("state = ?"); args.push(f.state); }
      if (f.template) { where.push("template = ?"); args.push(f.template); }
      if (f.q) {
        const like = likePattern(f.q);
        where.push("(to_address LIKE ? ESCAPE '\\' OR subject LIKE ? ESCAPE '\\')");
        args.push(like, like);
      }
      const sql = `SELECT * FROM emails ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT ?`;
      return (db.prepare(sql).all(...args, Math.min(f.limit ?? 200, 500)) as Row[]).map(toEmail);
    },
    emailsFor(ref: { leadId?: string; viewingId?: string }): EmailMessage[] {
      const sql = ref.leadId
        ? "SELECT * FROM emails WHERE lead_id = ? OR viewing_id IN (SELECT id FROM viewing_requests WHERE lead_id = ?) ORDER BY created_at"
        : "SELECT * FROM emails WHERE viewing_id = ? ORDER BY created_at";
      const args = ref.leadId ? [ref.leadId, ref.leadId] : [ref.viewingId];
      return (db.prepare(sql).all(...args) as Row[]).map(toEmail);
    },
    claimEmail(id: string, retryable: EmailState[], at = now()): EmailMessage | null {
      const placeholders = retryable.map(() => "?").join(",");
      const info = db.prepare(`UPDATE emails SET state = 'processing', updated_at = ? WHERE id = ? AND state IN (${placeholders})`).run(at, id, ...retryable);
      return info.changes ? repo.getEmail(id) : null;
    },
    recordEmailAttempt(
      id: string,
      state: EmailState,
      d: { transport?: EmailMessage["transport"]; providerMessageId?: string | null; error?: string | null },
      at = now(),
    ) {
      const delivered = state === "sent" || state === "mocked" || state === "previewed";
      db.prepare(
        `UPDATE emails SET state = ?, transport = COALESCE(?, transport), provider_message_id = ?, last_error_safe = ?, attempts = attempts + 1,
           updated_at = ?, delivered_at = CASE WHEN ? THEN ? ELSE delivered_at END WHERE id = ?`,
      ).run(state, d.transport ?? null, clip(d.providerMessageId ?? null), clip(d.error ?? null), at, delivered ? 1 : 0, at, id);
    },
    /** When a buyer unsubscribes, any marketing email not yet sent is skipped. */
    skipPendingMarketing(leadId: string, at = now()): number {
      return db
        .prepare("UPDATE emails SET state = 'skipped', last_error_safe = 'Buyer unsubscribed before sending', updated_at = ? WHERE lead_id = ? AND category = 'marketing' AND state IN ('pending','failed','unknown')")
        .run(at, leadId).changes;
    },

    // -- execution log -------------------------------------------------------------
    logRun(r: { kind: AutomationRun["kind"]; refId?: string | null; label: string; outcome: string; httpStatus?: number | null; durationMs?: number | null; detail?: string | null }, at = now()) {
      db.prepare("INSERT INTO automation_runs (kind, ref_id, label, outcome, http_status, duration_ms, detail_safe, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
        r.kind, r.refId ?? null, r.label.slice(0, 80), r.outcome.slice(0, 40), r.httpStatus ?? null, r.durationMs ?? null, clip(r.detail ?? null), at);
      db.prepare("DELETE FROM automation_runs WHERE id <= (SELECT MAX(id) - 5000 FROM automation_runs)").run();
    },
    listRuns(limit = 100, refId?: string): AutomationRun[] {
      const rows = refId
        ? db.prepare("SELECT * FROM automation_runs WHERE ref_id = ? ORDER BY id DESC LIMIT ?").all(refId, Math.min(limit, 500))
        : db.prepare("SELECT * FROM automation_runs ORDER BY id DESC LIMIT ?").all(Math.min(limit, 500));
      return (rows as Row[]).map(toRun);
    },

    /** Work interrupted by a previous shutdown is reported honestly as unknown. */
    recoverStaleProcessing(olderThanMs = 5 * 60_000, at = new Date()) {
      const cutoff = new Date(at.getTime() - olderThanMs).toISOString();
      const msg = "Interrupted before a result was received";
      const j = db.prepare("UPDATE automation_jobs SET state = 'unknown', last_error_safe = ?, updated_at = ? WHERE state = 'processing' AND updated_at < ?").run(msg, at.toISOString(), cutoff).changes;
      const e = db.prepare("UPDATE emails SET state = 'unknown', last_error_safe = ?, updated_at = ? WHERE state = 'processing' AND updated_at < ?").run(msg, at.toISOString(), cutoff).changes;
      return j + e;
    },

    // -- inbound replay protection --------------------------------------------------
    /** Returns false if this nonce was already used (a replay). */
    useNonce(nonce: string, at = new Date()): boolean {
      db.prepare("DELETE FROM inbound_nonces WHERE received_at < ?").run(new Date(at.getTime() - 15 * 60_000).toISOString());
      return db.prepare("INSERT OR IGNORE INTO inbound_nonces (nonce, received_at) VALUES (?, ?)").run(nonce, at.toISOString()).changes === 1;
    },

    // -- dashboard ----------------------------------------------------------------------
    stats() {
      const count = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n;
      const group = (sql: string) => Object.fromEntries((db.prepare(sql).all() as { k: string; n: number }[]).map((r) => [r.k, r.n])) as Record<string, number>;
      return {
        leads: { total: count("SELECT COUNT(*) AS n FROM leads"), byTier: group("SELECT tier AS k, COUNT(*) AS n FROM leads GROUP BY tier"), byStatus: group("SELECT status AS k, COUNT(*) AS n FROM leads GROUP BY status") },
        viewings: { total: count("SELECT COUNT(*) AS n FROM viewing_requests"), byStatus: group("SELECT status AS k, COUNT(*) AS n FROM viewing_requests GROUP BY status") },
        emails: { total: count("SELECT COUNT(*) AS n FROM emails"), byState: group("SELECT state AS k, COUNT(*) AS n FROM emails GROUP BY state") },
        jobs: { total: count("SELECT COUNT(*) AS n FROM automation_jobs"), byState: group("SELECT state AS k, COUNT(*) AS n FROM automation_jobs GROUP BY state") },
      };
    },

    // -- admin ----------------------------------------------------------------------
    adminCount(): number {
      return (db.prepare("SELECT COUNT(*) AS n FROM admin_users").get() as { n: number }).n;
    },
    getAdminByEmail(email: string): { id: number; email: string; passwordHash: string } | null {
      const r = db.prepare("SELECT id, email, password_hash FROM admin_users WHERE email = ?").get(email) as
        | { id: number; email: string; password_hash: string }
        | undefined;
      return r ? { id: r.id, email: r.email, passwordHash: r.password_hash } : null;
    },
    upsertAdmin(email: string, passwordHash: string) {
      db.prepare(
        "INSERT INTO admin_users (email, password_hash, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash",
      ).run(email, passwordHash, now());
      // Changing a password revokes that admin's existing sessions.
      db.prepare("DELETE FROM admin_sessions WHERE admin_id = (SELECT id FROM admin_users WHERE email = ?)").run(email);
    },
    createSession(tokenHash: string, adminId: number, expiresAt: Date, at: Date = new Date()) {
      db.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").run(at.toISOString());
      db.prepare("INSERT INTO admin_sessions (token_hash, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
        tokenHash, adminId, at.toISOString(), expiresAt.toISOString());
    },
    getSession(tokenHash: string, at: Date = new Date()): { adminId: number; email: string; expiresAt: string } | null {
      const r = db
        .prepare(
          "SELECT s.admin_id, s.expires_at, u.email FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_id WHERE s.token_hash = ? AND s.expires_at > ?",
        )
        .get(tokenHash, at.toISOString()) as { admin_id: number; expires_at: string; email: string } | undefined;
      return r ? { adminId: r.admin_id, email: r.email, expiresAt: r.expires_at } : null;
    },
    deleteSession(tokenHash: string) {
      db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(tokenHash);
    },

    /** Owner-only reset: removes all leads, viewing requests, emails, automation history and sessions. Homes and admins stay. */
    resetDemoData(): { leads: number; viewings: number } {
      const leads = (db.prepare("SELECT COUNT(*) AS n FROM leads").get() as { n: number }).n;
      const viewings = (db.prepare("SELECT COUNT(*) AS n FROM viewing_requests").get() as { n: number }).n;
      db.transaction(() => {
        db.exec(`DELETE FROM automation_runs; DELETE FROM emails; DELETE FROM automation_jobs; DELETE FROM viewing_requests;
                 DELETE FROM lead_submissions; DELETE FROM leads; DELETE FROM inbound_nonces; DELETE FROM admin_sessions;`);
      })();
      return { leads, viewings };
    },
  };
  return repo;
}

export type Repository = ReturnType<typeof createRepository>;
