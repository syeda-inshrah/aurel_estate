# AUREL ESTATES — Master Development Specification
**Project:** Axonvia portfolio demonstration | **Version:** 1.0 | **Date:** 17 December 2026  
**Audience:** Claude Code, Kiro and Axonvia's technical team  
**Scope:** A small, premium, functional luxury real estate demo. Local development only until Inshrah explicitly approves deployment.

## 1. Mission and execution contract

Build a separate, original website that demonstrates how Axonvia combines high-end web development with intelligent lead management. A prospective real estate client should be able to browse homes, use a property concierge, request a viewing, and see how an inquiry becomes a managed lead.

- Aurel Estates is a fictional demonstration brand, not a licensed brokerage or an actual client. All properties, prices, images, contact details and example lead data are fictional or illustrative. Mark them clearly; never invent testimonials, awards, real listings, sales results or partnerships.
- Preserve the existing Axonvia agency website. Create this demo in its own directory/repository; do not redesign or edit the agency website.
- Inspect the current folder, Git status, installed runtime and package manager before making changes. If a project already exists, preserve its working code and user changes; otherwise scaffold a minimal project.
- Implement the phases below in order. Use the checklist as persistent progress, updating it after verified work. Do not stop at plans or screenshots.
- Use free/local options first. Do not sign up for services, purchase anything, require a credit card, obtain credentials, send real messages, push, deploy, or make changes to production without approval.
- Prefer modest scope, fewer dependencies, and a genuinely working vertical slice over an enormous unfinished application. Record blockers and continue independent tasks.
- Do not expose secrets. Request only the names of missing variables and explain where the founder must configure them privately.
- Run tests honestly. Do not claim integrations or hosted functionality are working if only a simulation has been tested.

## 2. Product and visual direction

**Brand:** AUREL ESTATES  
**Tagline:** Exceptional spaces. Intelligent experiences.  
**Hero:** Beyond a property. A place to belong.  
**Supporting line:** Discover exceptional homes, thoughtfully matched to your lifestyle.

| Token | Value | Usage |
|---|---|---|
| Forest | #17251F | Navigation, footer, dark sections |
| Champagne | #C5AB7C | Decorative details, outlined accents, primary buttons on dark |
| Ivory | #F5F1E8 | Main page backgrounds |
| Charcoal | #252525 | Body text |
| White | #FFFFFF | Cards and form surfaces |

Use Cormorant Garamond for elegant display headings and Manrope for clear body text, with locally licensed fonts or appropriate fallbacks. Ensure accessible contrast: do not use light champagne text on ivory. Use an original simple architectural A monogram or a typographic wordmark, not another company's logo.

Design like a luxury architecture editorial: full-bleed property photography, generous whitespace, large restrained serif typography, a strong grid, refined lines, subtle depth, and intentional asymmetry. Use subtle fade/reveal and image transitions; no generic AI robot graphics, decorative dashboards on the public homepage, excessive gradients, heavy 3D animation, scroll hijacking, or fake trust signals. Make the concierge feel like a discreet property advisor, not a distracting chatbot. Respect reduced-motion preferences.

### Visual assets
Provide six distinct high-quality property images (one per listing minimum; optional second image per home) and one wide landscape hero, preferably original AI-generated architectural photography or properly licensed stock. Aim for realistic Texas luxury residential architecture: warm travertine, natural wood, daylight, landscaped grounds, modern interiors. Save optimized WebP/AVIF assets under public/images/properties and public/images/hero; use locally available assets or clearly marked placeholders while awaiting originals. Do not scrape protected MLS or third-party listing photos. Document provenance and image credits in README. Do not imply images depict real listed properties. Provide descriptive alt text; optimize dimensions and use responsive image sizing.

### Layout
- Desktop: maximum content width around 1280px; 12-column design grid, generous margins. Hero includes a prominent photographic focal point and readable text.
- Tablet: 2-column listings; mobile: 1 column, accessible touch controls and a working menu. No horizontal scrolling.
- A clear unobtrusive footer/banner on all public pages: **Fictional real estate demo by Axonvia — illustrative properties only. No real appointments or transactions.**
- Primary CTA: Explore Properties. Secondary CTA: Ask the Property Concierge. On property details: Request a Demo Viewing.

## 3. Core features and routes

| Route | Required experience |
|---|---|
| / | Navigation, hero, featured listings, concise concierge introduction, how it works, about, contact CTA, demo disclosure |
| /properties | All six homes; filters, search, sorting, clear empty state and reset |
| /properties/[slug] | Image, price, city, bedrooms/baths/area, description, amenities, inquiry CTA, related listings |
| /concierge | Guided conversational property matcher; recommendation cards and viewing CTA |
| /viewing | Viewing request form, optionally prefilled from property or concierge |
| /request/success | Honest receipt and reference ID, next-step explanation; no sensitive URL parameters |
| /admin/login | Secure admin sign-in |
| /admin | Protected dashboard with inquiry list, details, status updates, automation state and summary |
| /privacy | Concise demo data-handling explanation, review before publication |

Use native navigation and standard semantics. All buttons must work or be clearly disabled with explanation. Home CTA and inquiry buttons must connect to real routes. Avoid mock search fields or non-functional controls.

## 4. Seed dataset — six fictional Texas properties

All USD asking prices are illustrative. Do not use actual street addresses, geocoding, maps or MLS IDs. Slugs and IDs must be stable.

| ID | Slug / Name | City | Type | Price USD | Beds | Baths | Area sq ft |
|---|---|---|---|---:|---:|---:|---:|
| AE-001 | ivory-residence / The Ivory Residence | Dallas | House | 875000 | 4 | 3 | 3100 |
| AE-002 | skyline-penthouse / The Skyline Penthouse | Austin | Condo | 1150000 | 3 | 3 | 2400 |
| AE-003 | oakwood-retreat / Oakwood Retreat | Houston | House | 645000 | 3 | 2 | 2280 |
| AE-004 | terrace-house / The Terrace House | Fort Worth | Townhouse | 495000 | 3 | 3 | 1920 |
| AE-005 | cedar-courtyard / Cedar Courtyard | San Antonio | House | 725000 | 4 | 3 | 2850 |
| AE-006 | lakeview-villa / Lakeview Villa | Austin | House | 1590000 | 5 | 4 | 4200 |

Descriptions / image directions:
- Ivory Residence: contemporary ivory stone facade, glass living area, landscaped patio.
- Skyline Penthouse: panoramic urban views, open-plan living, private terrace.
- Oakwood Retreat: warm modern home, shaded garden, dedicated study.
- Terrace House: refined brick architecture, rooftop terrace, compact urban living.
- Cedar Courtyard: courtyard-centered architecture, natural wood, flexible rooms.
- Lakeview Villa: expansive glazing, tranquil terrace, pool and open living spaces.

Property availability is always **Demo listing**, not real availability. Listing data must be shared between pages and concierge, not separately hardcoded.

### Filters and sorting
Provide city (all/specific), price range or maximum budget, minimum bedrooms, type, and optional text search. Combine filters with AND logic; sort price ascending/descending and default featured. Sync filters to query parameters if simple. Show match count, reset filters, and meaningful no-results guidance. Currency labels in USD. Validate malformed search parameters safely.

## 5. Concierge — the core interactive experience

Provide a conversational UI that helps users specify city, maximum budget, bedrooms and optional property type. Ask for missing preferences one at a time; display matching homes with price, attributes and clear reasons based on the dataset. If no exact match exists, explain and offer user-controlled relaxation of constraints. Never quietly recommend a property outside the stated budget.

### Implementation
1. Build a deterministic, server-side property matching function first (works without keys). Unit-test it. The fallback is labelled **Guided concierge — rule-based demo**, not a live AI model.
2. Optional Gemini integration: use a server-only SDK/API client, with a configurable model identifier and timeout. Check official provider documentation before choosing supported versions and limits. Use the model for intent extraction and natural-language phrasing only; validate its structured output and run the same authoritative matcher. Never allow the model to invent property facts, prices, addresses or bookings. Never let it execute SQL, send email or access admin information.
3. If no API key or the call fails, gracefully switch to rule-based matching. Clearly indicate mode; no blank screen.
4. Prefer selectable quick replies plus free text, accessible input and loading/error states. Keep history session-scoped; no unnecessary personal data in model requests. Limit input length and request rate.
5. Recommend only seeded listings; explain that the concierge is a demonstration, not a person or professional adviser. Avoid demographic targeting or inferences about protected characteristics; match only objective user-selected property preferences. No recommendations based on neighborhood ethnicity, religion or similar traits.
6. Request viewing CTA carries selected property ID; user confirms details in form. The bot must not submit a request or claim a booking is confirmed by itself.

## 6. Viewing request and lead pipeline

Required fields: name, email, property (valid seeded ID), preferred date and time window (Texas/Central time, America/Chicago), and demo consent acknowledgement. Optional: phone, city/preferences, budget, notes. Allow future dates only, reject malformed values and validate both client and server. Do not promise real availability, call scheduling or agent contact. Use sample data prompt and clearly request fictional/demo information. Public demo should not accept genuine customer PII until founder approves privacy and retention configuration.

Flow:
1. Client sends validated request to server.
2. Server stores lead with unique ID, timestamps, status New and automation status Pending; returns receipt only after storage succeeds.
3. Server queues/records dispatch to n8n via a server-only signed webhook (see below). Failure must not lose the lead. Local mode may use an output log or outbox and clearly label it as simulated.
4. Dashboard shows the lead and actual automation result. Confirmation is a **demo request receipt**, never a confirmed property booking.
5. Show useful error state if storage fails, preserve form fields, and prevent duplicate submission.

Use a client-generated submission/idempotency key validated server-side with unique constraint; duplicate retry returns original receipt, not another email or lead. Add a reasonable anti-abuse throttle and honeypot as applicable. Do not store raw secrets or unnecessary request data in logs.

## 7. Architecture — free-tier-first and local-first

Proposed stack (verify compatibility and service pricing/current limits when implementing; no assumption of permanent free hosting):
- Next.js App Router, TypeScript, Tailwind CSS, minimal existing UI utilities; responsive server-rendered listing pages with client-side interactive controls where needed.
- Persistence: Supabase Postgres + Supabase Auth for the hosted-ready path, using local Supabase CLI/Docker when available. SQL migrations, seeds and row-level security must be versioned. Do not create an external account or connect a live project without permission.
- If local Supabase is unavailable, implement an explicit LOCAL_DEMO adapter (e.g. a local SQLite DB with supported driver and development-only admin authentication); keep the same repository interface and domain validation. Never silently use an ephemeral memory store while claiming persistence. A local SQLite/file adapter is not a serverless hosted database. Do not build two complex full systems unnecessarily: choose the simplest working path after inspecting the environment, document which is implemented and which remains blocked.
- Automation: local n8n self-hosted if installed or available, with workflow JSON import/export and optional Google Sheets/test email node credentials. No public webhook exposure or paid n8n subscription required.
- AI: optional server-side Gemini adapter. Rule-based mode is valid for local demo, label it.
- Hosting candidate later: Vercel or equivalent with hosted compatible database, after verifying commercial/portfolio terms and quotas. No deployment now.

Suggested modules: app/(public), app/admin, app/api/viewings, app/api/concierge, lib/domain, lib/db, lib/auth, lib/automation, data/seed, public/images, automation/aurel-lead-workflow.json, tests, README.md, .env.example. Adapt to existing conventions.

### Data model
- properties: id, slug unique, name, city, type, price_usd, bedrooms, bathrooms, area_sqft, description, amenities, image_paths, featured.
- leads: id UUID, property_id nullable only if general inquiry supported, name, email, phone nullable, budget_usd nullable, preferences, preferred_date, time_window, timezone, notes, status, automation_status, submission_key unique, created_at, updated_at, consent_at.
- automation_events/outbox: event_id, lead_id, event_type, idempotency_key unique, state, attempts, last_error_safe, created_at, updated_at. Never store webhook credentials or full PII in event logs.

Keep public reads restricted to seeded property data, and write leads via validated server code. Admin reads/updates require authorization; no client-side service role key. Apply DB constraints and safe parameterized access, migrations and seed scripts. Test persistence across reloads/restarts.

### Configuration contract
Provide .env.example with empty placeholders and actual setup commands in README. Adapt variable names if stack requires:
- APP_URL, DEMO_MODE=true, DATA_ADAPTER
- DATABASE_URL (server-only, if used)
- NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (only intended public credentials), SUPABASE_SERVICE_ROLE_KEY (server-only, only if genuinely needed)
- GEMINI_API_KEY, GEMINI_MODEL (optional, server-only)
- N8N_WEBHOOK_URL, N8N_WEBHOOK_SECRET, AUTOMATION_MODE=simulate
- EMAIL_MODE=preview, DEMO_TEST_RECIPIENT (owner-approved address only), safe sender configuration via n8n credentials
- ADMIN_SECRET or local admin setup parameters only if chosen local adapter requires them; no default production password.
Never commit .env.local, credentials, DB files containing leads or tokens. Do not paste secrets into terminal output or AI prompts. Fail safely when configuration is absent.

## 8. n8n lead automation and confirmations

Create a reusable importable JSON workflow and document setup, credentials and example input/output. Use demo fixtures and disabled sending/preview by default.

Recommended nodes: authenticated Webhook → Validate/Normalize → Idempotency check → Append/upsert Google Sheets row (Lead ID, Property ID, Name, Email, Budget, Preferred Window, Date, Status) → Build confirmation → test email/preview → respond with result. Where n8n node versions differ, inspect installed version and adapt. Use a stable lead ID for deduplication; a Sheets append is not inherently idempotent. Prefer durable event handling and check/update based on lead ID; avoid parallel duplicate processing. A failed email must not re-append an existing lead.

Server-to-server webhook: fixed configured HTTPS URL outside local dev; secret header or HMAC with timestamp and replay protection, verify before actions. Use n8n credentials or environment configuration; never put secrets in exported JSON. Restrict payload to necessary fields. Return structured result distinguishing sheet write, email preview, sent, failure or duplicate. Treat timeout as unknown until verified, not success. Use bounded retry/backoff and manual admin retry with idempotency. Record processing state only on trusted response/authenticated callback. Avoid public n8n endpoints and user-supplied URLs.

**Default behavior:** No actual email or Google Sheets export of real visitor data. Generate a preview email, e.g.:
- Subject: Aurel Estates — demo viewing request received
- Thank the user, list fictional selected home and preferred time window, show request reference, state explicitly no real viewing is scheduled.
- Only in an explicitly enabled test mode, after approval, send to the configured test inbox (not arbitrary submitted recipient). Label dashboard statuses accurately: simulated, pending, recorded, previewed, failed or sent as applicable.

If credentials are missing, deliver a functional local receipt, persisted lead and an honest automation preview, plus importable workflow and clear setup instructions. Do not mark real Sheets/email integrations verified unless tested with approved dummy data.

## 9. Admin dashboard

Keep this focused: header, summary tiles (total inquiries, new, in review, closed), status filter, searchable inquiry table, detail view, status dropdown (New / In review / Contacted / Closed), automation state, and optional demo-only CSV export with spreadsheet formula-injection protection. Show true counts from stored data. No invented revenue/analytics.

Secure all admin pages AND API routes on the server. Use Supabase Auth if available with authorized admin identity/role; local fallback should use a deliberately configured secret, hashed credentials with a maintained password library, secure session handling and no public registration. Use HTTP-only, SameSite cookies, secure cookies on HTTPS, CSRF protection or same-origin checks for mutations, logout, and rate limiting; no client-only password check. Prevent unauthorized lead access by ID. Do not share admin credentials with prospects; create a separate sample-data read-only showcase if public demonstration is later desired.

## 10. Security, accessibility and performance baseline

- Validate and limit all input with a schema library or equivalent; escape display content and use safe database queries. Block arbitrary redirects, unsafe HTML and unexpected external requests.
- Set conservative security headers appropriate to the stack. Keep sessions/keys server-only; audit dependency vulnerabilities and do not claim security certification. Redact PII from logs and screenshots. Provide an owner-only demo data reset/delete path or script.
- Use keyboard navigation, semantic HTML, labels, visible focus, logical heading order, descriptive errors, accessible dialogs, screen reader status announcements and adequate contrast. Support prefers-reduced-motion.
- Test desktop and mobile widths 360, 390, 768, 1024 and 1440px. Optimize hero assets, lazy-load below-fold media, avoid layout shifts and expensive animations.
- Use page metadata and descriptive titles, original favicon/wordmark, and noindex for the fictional demo and admin pages. No false real-estate structured data or marketing tracking by default.

## 11. Implementation sequence and acceptance checklist

### Phase 1 — Foundation
- [x] Inspect directory/runtime; initialize separate project without touching Axonvia.
- [x] Install minimal compatible dependencies; set tokens, typography, layout, navigation, footer and demo disclosure.
- [x] Add six seed properties, stable slugs, asset manifest and image placeholders or approved local imagery.
- [x] Build luxury homepage; verify mobile navigation and CTAs.

### Phase 2 — Property experience
- [x] Implement listing grid, combined filters, reset, sorting and empty state.
- [x] Implement property details and related homes; unknown slug returns proper 404.
- [x] Confirm all six listings use the same authoritative dataset and visibly labelled demo facts.

### Phase 3 — Concierge
- [x] Implement and test deterministic matcher, conversation UI and listing actions.
- [x] Implement optional Gemini adapter if feasible; missing/failing key falls back safely.
- [x] Test exact match (Austin, <= $1.2M, >=3 bedrooms → AE-002), no match (budget $100k), combined filters and malformed input.

### Phase 4 — Persistence and lead capture
- [x] Choose and document working local DB/auth path; create migrations/seeds.
- [x] Implement viewing form, validation, timezone display, receipt and idempotency.
- [x] Verify valid submission persists; invalid input rejected; repeat submission does not duplicate. Use five dummy leads only.

### Phase 5 — n8n automation
- [x] Build exportable workflow JSON and README instructions; add safe webhook authentication and idempotent dispatch.
- [x] Demonstrate local preview without secrets or external messages.
- [ ] If approved test credentials exist, verify sheet upsert and confirmation delivery to test mailbox; otherwise mark integration configuration pending. **→ Configuration pending:** no credentials were provided; Sheets/email not verified.
- [x] Simulate webhook timeout, failure, retry and duplicate; lead is retained and UI reports true state.

### Phase 6 — Admin
- [x] Implement authenticated dashboard, status update, lead detail, actual counts and logout.
- [x] Test direct unauthorized page/API access, ID access, invalid status and persistence across restart.
- [x] Ensure no real lead data or credentials appear in public/demo routes.

### Phase 7 — QA and handoff
- [x] Run lint, typecheck, relevant unit/integration tests and production build using actual repository scripts.
- [x] Browser-test desktop/mobile; verify filters, concierge, request, receipt, admin, errors, keyboard operation and responsive images.
- [x] Run local accessibility/performance checks where tooling available; record actual results; do not invent scores.
- [x] Review Git diff, secret exposure, dependency risks, demo disclaimers and image provenance.
- [x] Provide local run commands, setup instructions, screenshots or manual verification steps and a final completion report.

## 12. Deployment readiness checklist — DO NOT DEPLOY

These are future approval gates, not tasks to execute now.
- [ ] Founder approves visual design, functionality and actual demo content.
- [ ] Verify current hosting, database, model and n8n quotas/terms for portfolio/business use; ask before any cost.
- [ ] Configure hosted database, migrations, protected admin identity, HTTPS and server environment secrets; verify persistent storage and least privilege.
- [ ] Keep simulated automation and test-only email unless explicitly authorized; confirm privacy/retention and abuse controls before accepting real customer data.
- [ ] Verify noindex, security headers, logs, backups, rollback path, error monitoring and domain ownership.
- [ ] Wait for explicit deployment approval. Do not push, publish, deploy or create hosting resources merely because local tests pass.

## 13. Handoff and progress log

Maintain this table in every coding session. Statuses: Pending / In progress / Verified / Blocked / Simulated only. Update checkboxes only for completed, verified items.

| Phase | Status | Evidence, files and blockers |
|---|---|---|
| 1 Foundation | Verified | Next.js 16 + Tailwind 4 in this folder only (Axonvia untouched). Tokens/type in `src/app/globals.css`, `layout.tsx` (next/font/local, OFL fonts). Seed: `src/data/properties.ts`. Supplied owner assets (15 files, `IMAGE_ASSETS.md`): hero, About, 6 exterior/interior pairs and logo, used unaltered at native aspect ratios (tests in `tests/unit/properties.test.ts`, `quality.spec.ts`). Mobile menu/CTAs: e2e `public.spec.ts` |
| 2 Properties | Verified | `/properties` (AND filters, URL sync, sort, reset, empty state, malformed params), `/properties/[slug]` (SSG, 404 for unknown), related homes. Unit `filters.test.ts`, e2e |
| 3 Concierge | Verified (rule-based); Gemini implemented, live API unverified | `src/lib/concierge/*`, `/api/concierge`, `ConciergeChat.tsx`. Spec cases unit-tested (AE-002 exact, $100k no match, combined, malformed) and e2e. Gemini tested with mocked HTTP only; no key configured |
| 4 Lead capture | Verified | LOCAL_DEMO SQLite adapter (`src/lib/db`), versioned migrations, seed + 5 dummy leads script. Viewing form/receipt, zod client+server, CT timezone, idempotency key (UNIQUE), honeypot, rate limit. Integration + e2e (double-click → one lead). Supabase: not implemented (no Docker/CLI) |
| 5 Automation | Verified locally; Sheets/email configuration pending | (superseded by phase 8: six workflows in `automation/workflows/`) Original single workflow + README; HMAC+nonce+timestamp; outbox with claim, retries, timeout→unknown. Mock receiver tests (fail/timeout/flaky/reject/duplicate). Real n8n 1.123 (local, 127.0.0.1): import+activate OK, `verify:n8n` 6/6, app→n8n end to end = previewed. No credentials used |
| 6 Admin | Verified | `/admin/login`, `/admin`, `/admin/leads/[id]`, admin APIs. bcrypt, hashed DB sessions, HttpOnly SameSite=Strict, same-origin checks, rate limit, no registration/default password. e2e: unauth 401/redirect, forged cookie, invalid status 422, cross-origin 403, unknown id 404, logout; restart persistence (integration) |
| 7 QA | Verified | lint 0, typecheck 0, Vitest 73/73, build OK, Playwright 33/33 (axe WCAG 2.1 AA: no serious/critical; 360–1440 px no overflow), Lighthouse recorded in `docs/QA-REPORT.md`, `npm audit` 0 vulnerabilities, secret scan clean |
| 8 AI upgrade (17 Dec 2026) | Verified locally; live AI, SMTP provider, Sheets: configuration pending | Concierge: lifestyle and timeline understanding, intents, conversational consented lead capture (`/api/leads`), lifestyle-ordered cards, no-match fallback. Qualification Hot/Warm/Cold with visible reasons (`src/lib/domain/qualification.ts`). Viewings Pending → Confirmed / Cancelled with duplicate prevention. Branded emails (mock outbox by default, nodemailer SMTP, or n8n) with demo guard, opt-in, unsubscribe, one follow-up. Six n8n workflows (`automation/workflows/`). Admin: overview, leads, viewings, emails, automation, CSV. Migration 2 (verified on a copy of the real DB). Evidence: lint 0, typecheck 0, Vitest 114/114, build OK, Playwright 41/41, `npm audit` 0, live n8n 1.123: 13/13 plus the follow-up schedule. Docs: `docs/AUTOMATION_GUIDE.md`, `docs/N8N_SETUP.md`, `docs/QA-REPORT.md` |
| Deployment | Not authorized | Local only. Nothing pushed, deployed, purchased or emailed |

Final report must list changed files, actual command outputs, verified user journeys, implemented adapter/modes, missing configuration, known limitations, screenshots/preview steps, and exact next action for founder. State whether AI and email/Sheets are real or simulated. Include README with local start, seed, test, workflow import, admin setup and reset instructions. Keep all work local.

### Resume instruction for Claude Code / Kiro
Read this file completely and inspect the repository and Git diff. Verify completed work, continue the first unchecked phase, preserve unrelated edits, update the progress log before ending, and stop only for genuine blockers or authorization required. Never deploy without approval.
