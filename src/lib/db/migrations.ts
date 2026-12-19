/**
 * Versioned SQLite migrations for the LOCAL_DEMO adapter. Applied in order,
 * once each, inside a transaction. Never edit a shipped migration: add a new one.
 * (Kept as TypeScript strings so they ship inside the Next.js server bundle.)
 */
import type Database from "better-sqlite3";
import { leadFromViewingRows } from "./migrate-helpers";

export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** Optional data step, run in the same transaction after `sql`. */
  run?: (db: Database.Database) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: "init",
    sql: `
CREATE TABLE properties (
  id           TEXT PRIMARY KEY CHECK (id GLOB 'AE-[0-9][0-9][0-9]'),
  slug         TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z]*' AND length(slug) <= 60),
  name         TEXT NOT NULL,
  city         TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('House','Condo','Townhouse')),
  price_usd    INTEGER NOT NULL CHECK (price_usd > 0),
  bedrooms     INTEGER NOT NULL CHECK (bedrooms > 0),
  bathrooms    INTEGER NOT NULL CHECK (bathrooms > 0),
  area_sqft    INTEGER NOT NULL CHECK (area_sqft > 0),
  description  TEXT NOT NULL,
  amenities    TEXT NOT NULL,   -- JSON array
  image_paths  TEXT NOT NULL,   -- JSON array
  featured     INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0,1))
);

CREATE TABLE leads (
  id                 TEXT PRIMARY KEY,
  reference          TEXT NOT NULL UNIQUE,
  property_id        TEXT NOT NULL REFERENCES properties(id),
  name               TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  email              TEXT NOT NULL CHECK (length(email) <= 254),
  phone              TEXT CHECK (phone IS NULL OR length(phone) <= 25),
  budget_usd         INTEGER CHECK (budget_usd IS NULL OR budget_usd > 0),
  preferences        TEXT CHECK (preferences IS NULL OR length(preferences) <= 300),
  preferred_date     TEXT NOT NULL CHECK (preferred_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  time_window        TEXT NOT NULL CHECK (time_window IN ('morning','midday','afternoon')),
  timezone           TEXT NOT NULL DEFAULT 'America/Chicago',
  notes              TEXT CHECK (notes IS NULL OR length(notes) <= 1000),
  status             TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_review','contacted','closed')),
  automation_status  TEXT NOT NULL DEFAULT 'pending'
                     CHECK (automation_status IN ('pending','processing','simulated','recorded','previewed','sent','duplicate','failed','unknown')),
  submission_key     TEXT NOT NULL UNIQUE,
  consent_at         TEXT NOT NULL,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX leads_created_at ON leads (created_at DESC);
CREATE INDEX leads_status ON leads (status);

-- Outbox. Holds no PII and no webhook credentials: only ids and safe state.
CREATE TABLE automation_events (
  id               TEXT PRIMARY KEY,
  lead_id          TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  event_type       TEXT NOT NULL,
  idempotency_key  TEXT NOT NULL UNIQUE,
  state            TEXT NOT NULL DEFAULT 'pending'
                   CHECK (state IN ('pending','processing','simulated','recorded','previewed','sent','duplicate','failed','unknown')),
  attempts         INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_safe  TEXT CHECK (last_error_safe IS NULL OR length(last_error_safe) <= 200),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX automation_events_lead ON automation_events (lead_id);

CREATE TABLE admin_users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  email          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash  TEXT NOT NULL,
  created_at     TEXT NOT NULL
);

-- Only a SHA-256 hash of each session token is stored.
CREATE TABLE admin_sessions (
  token_hash  TEXT PRIMARY KEY,
  admin_id    INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX admin_sessions_expires ON admin_sessions (expires_at);
`,
  },
  {
    version: 2,
    name: "leads-viewings-emails-automation",
    // Buyer leads become their own table; the old "leads" rows were viewing
    // requests and move to viewing_requests with pending/confirmed/cancelled
    // status. The outbox becomes a typed webhook queue, emails get their own
    // outbox, and every delivery attempt is logged.
    sql: `
ALTER TABLE leads RENAME TO viewing_requests_v1;

CREATE TABLE leads (
  id                      TEXT PRIMARY KEY,
  reference               TEXT NOT NULL UNIQUE,
  name                    TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  email                   TEXT NOT NULL UNIQUE CHECK (length(email) <= 254 AND email = lower(email)),
  phone                   TEXT CHECK (phone IS NULL OR length(phone) <= 25),
  city                    TEXT CHECK (city IS NULL OR length(city) <= 20),
  property_type           TEXT CHECK (property_type IS NULL OR property_type IN ('House','Condo','Townhouse','any')),
  budget_usd              INTEGER CHECK (budget_usd IS NULL OR budget_usd > 0),
  min_bedrooms            INTEGER CHECK (min_bedrooms IS NULL OR min_bedrooms BETWEEN 1 AND 10),
  timeline                TEXT CHECK (timeline IS NULL OR timeline IN ('asap','1-3m','3-6m','6-12m','browsing')),
  lifestyle               TEXT NOT NULL DEFAULT '[]',
  interested_property_ids TEXT NOT NULL DEFAULT '[]',
  source                  TEXT NOT NULL CHECK (source IN ('concierge','viewing')),
  tier                    TEXT NOT NULL CHECK (tier IN ('hot','warm','cold')),
  score                   INTEGER NOT NULL CHECK (score >= 0),
  score_reasons           TEXT NOT NULL DEFAULT '[]',
  status                  TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_review','contacted','closed')),
  contact_consent_at      TEXT NOT NULL,
  marketing_consent       INTEGER NOT NULL DEFAULT 0 CHECK (marketing_consent IN (0,1)),
  marketing_consent_at    TEXT,
  unsubscribed_at         TEXT,
  unsubscribe_token       TEXT NOT NULL UNIQUE,
  follow_up_sent_at       TEXT,
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL
);

-- Idempotency for concierge lead captures (a retried submission returns the same lead).
CREATE TABLE lead_submissions (
  submission_key  TEXT PRIMARY KEY,
  lead_id         TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  created_at      TEXT NOT NULL
);

CREATE TABLE viewing_requests (
  id              TEXT PRIMARY KEY,
  reference       TEXT NOT NULL UNIQUE,
  lead_id         TEXT REFERENCES leads(id) ON DELETE SET NULL,
  property_id     TEXT NOT NULL REFERENCES properties(id),
  name            TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  email           TEXT NOT NULL CHECK (length(email) <= 254),
  phone           TEXT CHECK (phone IS NULL OR length(phone) <= 25),
  budget_usd      INTEGER CHECK (budget_usd IS NULL OR budget_usd > 0),
  preferences     TEXT CHECK (preferences IS NULL OR length(preferences) <= 300),
  preferred_date  TEXT NOT NULL CHECK (preferred_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  time_window     TEXT NOT NULL CHECK (time_window IN ('morning','midday','afternoon')),
  timezone        TEXT NOT NULL DEFAULT 'America/Chicago',
  notes           TEXT CHECK (notes IS NULL OR length(notes) <= 1000),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  status_note     TEXT CHECK (status_note IS NULL OR length(status_note) <= 300),
  confirmed_at    TEXT,
  cancelled_at    TEXT,
  submission_key  TEXT NOT NULL UNIQUE,
  consent_at      TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

INSERT INTO viewing_requests (id, reference, lead_id, property_id, name, email, phone, budget_usd, preferences, preferred_date,
  time_window, timezone, notes, status, status_note, cancelled_at, submission_key, consent_at, created_at, updated_at)
SELECT id, reference, NULL, property_id, name, lower(email), phone, budget_usd, preferences, preferred_date,
  time_window, timezone, notes,
  CASE status WHEN 'closed' THEN 'cancelled' ELSE 'pending' END,
  CASE status WHEN 'closed' THEN 'Migrated from inquiry status "Closed"' ELSE NULL END,
  CASE status WHEN 'closed' THEN updated_at ELSE NULL END,
  submission_key, consent_at, created_at, updated_at
FROM viewing_requests_v1;

-- Outbound signed webhooks to n8n. No PII is stored here: payloads are built at send time.
CREATE TABLE automation_jobs (
  id               TEXT PRIMARY KEY,
  event_type       TEXT NOT NULL CHECK (event_type IN ('lead.captured','lead.qualified','viewing.requested','viewing.confirmed','viewing.cancelled','admin.alert')),
  lead_id          TEXT REFERENCES leads(id) ON DELETE CASCADE,
  viewing_id       TEXT REFERENCES viewing_requests(id) ON DELETE CASCADE,
  idempotency_key  TEXT NOT NULL UNIQUE,
  state            TEXT NOT NULL DEFAULT 'pending'
                   CHECK (state IN ('pending','processing','simulated','delivered','duplicate','failed','unknown')),
  result           TEXT CHECK (result IS NULL OR length(result) <= 40),
  attempts         INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_safe  TEXT CHECK (last_error_safe IS NULL OR length(last_error_safe) <= 200),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

INSERT INTO automation_jobs (id, event_type, lead_id, viewing_id, idempotency_key, state, result, attempts, last_error_safe, created_at, updated_at)
SELECT id, 'viewing.requested', NULL, lead_id, 'viewing.requested:' || lead_id,
  CASE WHEN state IN ('recorded','previewed','sent') THEN 'delivered' ELSE state END,
  CASE WHEN state IN ('recorded','previewed','sent') THEN state ELSE NULL END,
  attempts, last_error_safe, created_at, updated_at
FROM automation_events;

-- Email outbox: the rendered message is stored so the admin preview is exactly what was (or would be) sent.
CREATE TABLE emails (
  id                   TEXT PRIMARY KEY,
  template             TEXT NOT NULL CHECK (template IN ('welcome','viewing-ack','viewing-confirmed','viewing-cancelled','recommendations','follow-up','admin-viewing-request')),
  category             TEXT NOT NULL CHECK (category IN ('transactional','marketing','internal')),
  lead_id              TEXT REFERENCES leads(id) ON DELETE CASCADE,
  viewing_id           TEXT REFERENCES viewing_requests(id) ON DELETE CASCADE,
  to_address           TEXT NOT NULL CHECK (length(to_address) <= 254),
  subject              TEXT NOT NULL CHECK (length(subject) <= 200),
  html                 TEXT NOT NULL,
  text                 TEXT NOT NULL,
  idempotency_key      TEXT NOT NULL UNIQUE,
  state                TEXT NOT NULL DEFAULT 'pending'
                       CHECK (state IN ('pending','processing','mocked','sent','previewed','blocked','skipped','failed','unknown')),
  transport            TEXT CHECK (transport IS NULL OR transport IN ('mock','smtp','n8n')),
  provider_message_id  TEXT CHECK (provider_message_id IS NULL OR length(provider_message_id) <= 200),
  attempts             INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_safe      TEXT CHECK (last_error_safe IS NULL OR length(last_error_safe) <= 200),
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL,
  delivered_at         TEXT
);

-- Execution history: one row per delivery attempt or scheduled run. No message content, no PII.
CREATE TABLE automation_runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  kind         TEXT NOT NULL CHECK (kind IN ('webhook','email','follow-up-sweep')),
  ref_id       TEXT,
  label        TEXT NOT NULL CHECK (length(label) <= 80),
  outcome      TEXT NOT NULL CHECK (length(outcome) <= 40),
  http_status  INTEGER,
  duration_ms  INTEGER,
  detail_safe  TEXT CHECK (detail_safe IS NULL OR length(detail_safe) <= 200),
  created_at   TEXT NOT NULL
);

-- Replay protection for signed requests from n8n to the app.
CREATE TABLE inbound_nonces (
  nonce        TEXT PRIMARY KEY,
  received_at  TEXT NOT NULL
);

DROP TABLE automation_events;
DROP TABLE viewing_requests_v1;

CREATE INDEX leads_created ON leads (created_at DESC);
CREATE INDEX leads_tier ON leads (tier);
CREATE INDEX viewing_requests_created ON viewing_requests (created_at DESC);
CREATE INDEX viewing_requests_status ON viewing_requests (status);
CREATE INDEX viewing_requests_lead ON viewing_requests (lead_id);
CREATE INDEX viewing_requests_open ON viewing_requests (email, property_id, status);
CREATE INDEX automation_jobs_state ON automation_jobs (state, created_at DESC);
CREATE INDEX emails_state ON emails (state, created_at DESC);
CREATE INDEX emails_lead ON emails (lead_id);
CREATE INDEX automation_runs_created ON automation_runs (created_at DESC);
`,
    // Every migrated viewing request gets a buyer lead (one per email address).
    run: (db) => leadFromViewingRows(db),
  },
];
