# Aurel Estates: automation guide

How a visitor becomes a qualified lead, how viewings move from request to confirmation, and what
each automated step does. For installing and wiring n8n, see [N8N_SETUP.md](N8N_SETUP.md).

> Aurel Estates is a fictional demo by Axonvia. All homes, people and messages are illustrative.

## What is live and what is simulated

| Piece | Default (no configuration) | With configuration | Verified |
|---|---|---|---|
| Concierge (location, type, budget, bedrooms, lifestyle, timeline) | Rule-based, working | Optional Groq extraction (`GROQ_API_KEY` + `GROQ_MODEL`) | Rule-based: unit, integration and browser tests. Groq: mocked HTTP tests; live status in the QA report |
| Lead capture, qualification, viewing requests, duplicate prevention | Working, stored in local SQLite | (same) | Unit, integration and browser tests |
| Admin dashboard (overview, leads, viewings, emails, automation, CSV) | Working | (same) | Browser tests, axe-core accessibility |
| Emails | **Simulated**: rendered and stored in the local mock outbox, previewable in the dashboard | `EMAIL_TRANSPORT=smtp` (nodemailer) or `n8n` | SMTP: delivered to a **local SMTP server** in integration tests. **Not sent through a real provider**: no credentials were used |
| n8n workflows | **Simulated**: events are logged as *Simulated*, nothing leaves the machine | `AUTOMATION_MODE=webhook` | Five webhook workflows imported into **real local n8n 1.123** and passed 13/13 live checks. Follow-up schedule executed against the app. Google Sheets and SMTP inside n8n **not verified** (no credentials) |

## The visitor journey

```
Visitor ──► Concierge ──(Save my search, consent)──► Lead (AEL-…) ──► Welcome email
   │            │                                         │          (+ recommendations, opt-in only)
   │            └─ cards: price, image, "Request a Demo Viewing"
   ▼                                                      ▼
Viewing form ──► Viewing request (AER-…, Pending) ──► Acknowledgement email ("not yet confirmed")
                                                  └─► Desk notification email
Admin ──► Confirm ──► Confirmed ──► Confirmation email
      └─► Cancel  ──► Cancelled ──► Cancellation email
Schedule (n8n, daily) ──► app decides who is due ──► one follow-up reminder (opt-in only)
```

The app is the system of record. Every operation stores its data **and** queues its emails and n8n
events in one database transaction. Delivery runs after the response is sent. Emails and n8n events
are independent, so n8n being down never stops an email, and neither can lose a lead.

## Concierge

- Understands city, budget, bedrooms, home type, lifestyle (pool, views, waterfront, outdoor living,
  home office, garden, city living, entertaining, fireplace, guest space, low maintenance) and buying
  timeline, from free text or quick replies.
- **Never invents a home.** Results come only from the six-listing catalogue, through a deterministic
  matcher. Groq, when enabled, only extracts preferences; its output is validated against fixed lists.
- Lifestyle **orders** results (best fit first, with "Suits your interest in …"). It never hides a home
  that meets the hard criteria.
- No match: the concierge says so and offers explicit ways to widen the search. It never shows
  out-of-budget homes by itself.
- Saving a search is conversational: name → email → optional phone → consent. Contact details go only
  to `/api/leads`, never to the concierge endpoint or the AI provider, and are not kept in tab storage.

## Lead qualification (transparent rules)

| Signal | Points |
|---|---|
| Buying timeline: within a month / 1–3 months / 3–6 months / 6–12 months / browsing or not stated | 40 / 30 / 15 / 5 / 0 |
| Requested a viewing | 25 |
| Budget fits at least one listing (stated but no fit) | 15 (5) |
| Phone number provided | 5 |

**Hot** ≥ 60, **Warm** 30–59, **Cold** < 30. A buyer who says they are just browsing is never Hot.
Never scored: name, email, age, family status, ethnicity, religion, disability, origin, or lifestyle
preferences. Each lead page shows every reason with its points. The rules live in
`src/lib/domain/qualification.ts`.

Leads are merged by email. A returning buyer's new details update the existing lead, and the tier is
recomputed. A tier change emits `lead.qualified`, and becoming Hot also emits `admin.alert`.

## Viewing requests

- Requested from a property page, the viewing form or a concierge card. They collect a preferred date
  (tomorrow to 180 days ahead, Texas time), a time window and contact details.
- Validation runs on the client and on the server, with the same schema.
- **Duplicate prevention:**
  - Resubmitting the same form returns the original receipt (submission key).
  - A second open request for the same home and email returns the existing request (`open-request`).
  - Once a request is cancelled, a new one can be made.
- **Statuses:** Pending confirmation → Confirmed, and Pending or Confirmed → Cancelled. Any other
  change is refused (HTTP 409).
- A pending request is never described as an appointment. The receipt, the acknowledgement email and the
  n8n payload all say *pending*. The n8n viewing workflow rejects a `viewing.requested` event whose
  status is not `pending`.

## Emails

All templates are branded (forest, champagne, ivory; serif headings), table-based with inline styles,
escape every dynamic value, include a plain-text version, and carry the demo disclosure.

| Template | Category | Sent when |
|---|---|---|
| Welcome | transactional | A new lead saves a search |
| Viewing request received | transactional | A viewing is requested (says *not yet a confirmed appointment*) |
| Viewing confirmed | transactional | An admin confirms (includes the admin's optional note) |
| Viewing cancelled | transactional | An admin cancels |
| Personalized recommendations | marketing | A lead opts in and at least one home matches |
| Follow-up reminder | marketing | Once, `FOLLOW_UP_DELAY_DAYS` after capture, if opted in, not unsubscribed, no viewing yet |
| Admin: new viewing request | internal | A viewing is requested (to `ADMIN_NOTIFY_EMAIL`) |

**Resend (SMTP).** Set `EMAIL_TRANSPORT=smtp`, `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465`,
`SMTP_SECURE=true`, `SMTP_USER=resend` and `SMTP_PASS` to a Resend API key (in `.env.local` only).
The sender `onboarding@resend.dev` works without a domain, but Resend then delivers only to the
address of the Resend account itself. To use another sender, verify a domain in Resend.

**Demo guard.** With `DEMO_MODE=true` (the default), every message is redirected to
`DEMO_TEST_RECIPIENT`, or blocked if it is unset. A second, independent check runs right before
sending, and the SMTP envelope names exactly one recipient. A missing `SMTP_PASS` stops delivery
before the provider is contacted. Failed messages can be retried from `/admin/automation`.

**Consent.** Marketing email needs the separate opt-in, and consent is re-checked when the message is
sent. Unsubscribe links lead to a confirmation page: opening the link alone, for example by a mail
scanner, changes nothing. Unsubscribing also skips any marketing message already queued. SMTP messages
carry `List-Unsubscribe` and `List-Unsubscribe-Post` headers.

**Delivery states** (shown in the dashboard):

| State | Meaning |
|---|---|
| Mock outbox (not sent) | Stored locally, previewable; nothing left the machine |
| Sent | Accepted by the SMTP server, or by n8n |
| Previewed by n8n (not sent) | n8n built it but is in preview mode |
| Blocked by demo guard | Demo mode is on and no test inbox is set |
| Skipped (no consent) | Marketing email without opt-in, or after unsubscribing |
| Failed | Retry is available; a generic reason is stored, never provider text |
| Unknown (timed out) | No answer in time; the outcome is not assumed |

**Demo guard.** With `DEMO_MODE=true` (default), real delivery goes only to `DEMO_TEST_RECIPIENT`:
every message is redirected there, or blocked if it is unset. The n8n email workflow repeats this
guard, sending only to its own `AUREL_TEST_RECIPIENT`.

## n8n events

| Event | Workflow (path) | Payload (minimum necessary) |
|---|---|---|
| `lead.captured` | 1 · New lead capture (`aurel-lead-capture`) | Reference, name, email, source, search preferences, consent flag. Never phone or notes |
| `lead.qualified` | 2 · Lead qualification (`aurel-lead-qualification`) | Reference, tier, score, reasons, dashboard link |
| `viewing.requested` / `.confirmed` / `.cancelled` | 3 · Viewing request notifications (`aurel-viewing-notifications`) | Viewing reference, home, date, window, status, lead reference and tier, dashboard link |
| `email.send` | 4 · Email delivery (`aurel-email-delivery`) | The rendered message (only when `EMAIL_TRANSPORT=n8n`) |
| `admin.alert` | 5 · Admin notifications (`aurel-admin-notifications`) | Lead reference, score, reasons, dashboard link. No contact details |
| (schedule) | 6 · Buyer follow-ups | n8n calls the app's `/api/automation/follow-ups`; the app applies the consent rules |

**Reliability.**

- **Authentication:** every request carries `X-Aurel-Timestamp`, `X-Aurel-Nonce` and `X-Aurel-Signature`
  (HMAC-SHA256 over `timestamp.nonce.body`).
- **Freshness and replay:** n8n rejects requests more than 5 minutes old, replayed nonces, and tampered or
  invalid payloads.
- **Retries:** network errors, 5xx and 429 are retried up to 3 times with backoff. A timeout becomes
  *Unknown*, never success, and is not retried blindly.
- **Idempotency:** each event has an idempotency key. n8n replies `duplicate` for keys it has already
  processed, so a manual retry never repeats work.
- **Execution logging:** every attempt is logged in the app (Automation → Execution log), without
  personal details. n8n keeps failed executions plus a PII-free log in workflow static data.
- **Recovery:** work interrupted by a restart is recorded as *Unknown*. The dashboard shows a
  failed-automation alert with **Retry all failed**, and each item can be retried individually.

## Admin dashboard

- **Overview:** lead totals by tier, viewing totals by status, email and n8n delivery counts,
  live-versus-simulated mode, recent leads and viewings, latest runs, and a failed-automation alert.
- **Leads:** filter by tier, status and source; search; CSV export. Each lead page shows the profile,
  why it got its tier, matching homes, viewings, emails and events, and a status control.
- **Viewings:** filter by status; search; CSV export. Each page has Confirm and Cancel, with an optional
  note to the buyer.
- **Emails:** filter by template and state. Each email has a sandboxed preview (scripts disabled),
  a plain-text view and a delivery log.
- **Automation:** n8n events with retry, the execution log, and *Run follow-up check now*.

All figures come from the database. Empty states explain how data arrives; nothing is hardcoded.

## Operating it

```bash
npm run db:seed-demo     # fictional leads, viewings (pending/confirmed/cancelled), mock emails, simulated events
npm run followups:run    # run the follow-up check once from the command line
npm run db:reset         # delete all leads, viewings, emails, automation history and sessions
npm run n8n:local        # start the local n8n with the secrets from .env.local (see N8N_SETUP.md)
npm run journey:live     # end-to-end check of Groq, Resend and n8n with one fictional buyer
```
