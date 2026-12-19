# Aurel Estates: fictional luxury real estate demo by Axonvia

> **Fictional real estate demo by Axonvia — illustrative properties only. No real appointments or transactions.**
> Every home, price, image and sample inquiry is fictional. Aurel Estates is not a brokerage. **Local development only. Nothing is deployed.**

This is a working portfolio project, not a static landing page.

- **Visitors:** browse six fictional Texas homes and talk to a property concierge that understands
  location, type, budget, bedrooms, lifestyle and buying timeline. They can save their search with
  consent and request viewings.
- **The site** qualifies each buyer with transparent rules, emails them with branded templates and
  sends signed events to n8n.
- **The admin** manages leads and confirms or cancels viewings in a protected dashboard.

Guides: [docs/AUTOMATION_GUIDE.md](docs/AUTOMATION_GUIDE.md) (how it works),
[docs/N8N_SETUP.md](docs/N8N_SETUP.md) (n8n), [docs/QA-REPORT.md](docs/QA-REPORT.md) (test results).

## What is real and what is simulated

| Capability | Status |
|---|---|
| Listings, filters, search, sorting, details, related homes | **Working.** One authoritative dataset (`src/data/properties.ts`) |
| Concierge: location, type, budget, bedrooms, lifestyle, timeline; result cards with price, image and a viewing button; no-match fallback | **Working, rule-based.** Never invents a home: results come only from the catalogue |
| Concierge, Groq intent extraction (free tier) | **Optional.** Off unless `GROQ_API_KEY` and `GROQ_MODEL` are set. Text is redacted of emails and phones first; output validated against fixed lists; falls back to rule-based. See the QA report for live verification status |
| Conversational lead capture with consent, Hot/Warm/Cold qualification with visible reasons | **Working.** Verified end to end |
| Viewing requests: validation, duplicate prevention, Pending → Confirmed / Cancelled | **Working.** Pending is never shown as an appointment |
| Emails (welcome, viewing received / confirmed / cancelled, recommendations, follow-up, desk notification) | **Simulated by default.** Rendered and stored in a local mock outbox, previewable at `/admin/emails`. Real SMTP is implemented and tested against a *local* SMTP server only; no provider credentials were used |
| Demo email guard | **On by default.** Real delivery goes only to `DEMO_TEST_RECIPIENT`, or is blocked |
| Marketing consent, one follow-up reminder, unsubscribe | **Working** (opt-in only, re-checked at send time) |
| n8n: six importable workflows (lead capture, qualification, viewing notifications, email delivery, admin alerts, scheduled follow-ups) | **Simulated by default.** Verified against **real local n8n 1.123**: imported and activated without edits, 13/13 live checks, follow-up schedule executed against the app |
| n8n signing, validation, retries, idempotency, execution log; site works with n8n down | **Working.** Tested against a mock and the real local n8n |
| Google Sheets rows, SMTP sending inside n8n | **Configuration pending.** No credentials were provided or used. Not verified |
| Persistence | **Working**, local SQLite (`DATA_ADAPTER=local-sqlite`). This is not a hosted database |
| Supabase (Postgres + Auth) adapter | **Not implemented.** The repository interface is ready for it |
| Admin dashboard and auth | **Working.** Overview, leads, viewings, emails, automation, search, filters, CSV. bcrypt hashes, DB-backed sessions, HTTP-only SameSite=Strict cookies, same-origin checks |

## Requirements

- Node.js 20.19+ (tested on 20.20.0) and npm
- No accounts, API keys, Docker or paid services are needed for the local demo

## Quick start

```bash
npm install
npm run icons:build         # optional: re-derives the favicon from the supplied logo's mark
npm run db:setup            # creates data/aurel.local.db, applies migrations, seeds the six homes
npm run admin:create        # interactive: choose an admin email and a password (12+ chars, hidden input)
npm run db:seed-demo        # optional: fictional leads, viewings, mock-outbox emails and simulated events
npm run dev                 # http://localhost:3000
```

Production-like local run: `npm run build && npm start`.

The database is also created on first request, so `db:setup` is optional. There is **no default admin
password**: until you run `admin:create`, `/admin/login` explains how to create one.

### Admin

- Sign in at `http://localhost:3000/admin/login` with the account you created.
- **Overview:** live totals by qualification and viewing status, email and n8n delivery counts, what is
  live and what is simulated, recent leads and viewings, and a failed-automation alert with *Retry all failed*.
- **Leads:** filters (tier, status, source), search, CSV export. Each lead page shows the profile, why
  it is Hot, Warm or Cold, matching homes, viewings, emails, n8n events and a status control.
- **Viewings:** confirm or cancel with an optional note. The buyer is emailed automatically.
- **Emails:** every message with its delivery state; sandboxed preview and plain-text view.
- **Automation:** n8n events with retry, the execution log, and *Run follow-up check now*.
- To change a password, run `npm run admin:create` again with the same email. This also revokes that admin's sessions.

### Reset demo data

```bash
npm run db:reset            # asks you to type "reset"; deletes leads, viewings, emails, automation history, sessions
npm run db:reset -- --yes   # non-interactive
```

Homes and admin accounts are kept. To remove everything, stop the server and delete `data/aurel.local.db`.

## Configuration

Copy `.env.example` to `.env.local` (gitignored). Every variable is optional for local use, and missing
values fail safely. The important ones:

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_PATH` | `./data/aurel.local.db` | Server-only. Gitignored. Backups go in `backups/` (also gitignored) |
| `APP_URL` | `http://localhost:3000` | Used for links in emails and n8n payloads |
| `EMAIL_TRANSPORT` | `mock` | `smtp` (with `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`) or `n8n` |
| `DEMO_MODE`, `DEMO_TEST_RECIPIENT` | `true`, empty | While on, real delivery goes only to the test inbox, or is blocked |
| `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL` | `.example` addresses | Sender, and recipient of new-viewing notifications |
| `FOLLOW_UP_DELAY_DAYS` | `3` | Days before the single follow-up reminder (opt-in only) |
| `AUTOMATION_MODE` | `simulate` | `webhook` requires `N8N_WEBHOOK_BASE_URL` (https, or http://localhost) and `N8N_WEBHOOK_SECRET` |
| `N8N_CALLBACK_SECRET` | empty | Separate secret (24+ chars) for n8n's follow-up schedule to call the app; empty keeps that endpoint closed |
| `GROQ_API_KEY`, `GROQ_MODEL` | empty, `openai/gpt-oss-20b` | Both required to enable AI intent extraction (Groq free tier). Model IDs: https://console.groq.com/docs/models |
| `ADMIN_SESSION_HOURS` | `8` | 1–24 |

Secrets belong only in `.env.local` (app) or n8n's own environment. Never commit them, and never paste them into prompts.

## Tests

```bash
npm run lint
npm run typecheck
npm test                    # Vitest: unit + integration (SQLite temp files, live mock webhook server)
npm run build
npm run test:e2e            # Playwright against the production build (run `npm run build` first)
npm run verify:n8n          # optional: live checks against a running n8n (see docs/N8N_SETUP.md)
npm run followups:run       # run the follow-up check once (same rules as the n8n schedule)
npm run n8n:local           # start local n8n with the secrets from .env.local
npm run journey:live        # live check: Groq → lead → viewing → confirm → Resend emails + n8n events
```

`test:e2e` starts `next start` on port 3200 with a throwaway database (`data/e2e/`) and a test-only admin
account. Its main test walks the whole journey: concierge → saved search with consent → viewing
request → admin qualification → confirmation → email preview. It also covers filters, duplicate
prevention, auth and authorization on every admin page and API, unsubscribe, and axe-core
accessibility (WCAG 2.1 AA) on public and admin pages. Layout is checked at 360/390/768/1024/1440 px,
along with responsive images, reduced motion and screenshots (written to `docs/screenshots/`). The
integration tests also run a local SMTP server and a mock n8n.

First run: `npx playwright install chromium`. On a minimal WSL/Ubuntu without sudo, Chromium may be
missing `libnss3`, `libnspr4` and `libasound2`. Either `sudo npx playwright install-deps chromium`, or
extract them without root:

```bash
mkdir -p ~/.local/pw-libs && cd ~/.local/pw-libs && apt-get download libnspr4 libnss3 libasound2
for f in *.deb; do dpkg -x "$f" root; done
export LD_LIBRARY_PATH=~/.local/pw-libs/root/usr/lib/x86_64-linux-gnu
```

## Architecture

```
src/
  data/properties.ts          authoritative catalogue (pages, concierge, emails and DB seed all read it)
  app/(public)/…              /, /properties, /properties/[slug], /concierge, /viewing, /request/success, /privacy, /unsubscribe
  app/admin/(protected)/…     overview, leads, viewings, emails, automation (+ detail pages); session enforced server-side
  app/api/concierge           POST: validate → (optional Groq extraction) → deterministic matcher
  app/api/leads               POST: consented lead capture
  app/api/viewings            POST: validate → store viewing + lead + queued emails/events atomically → receipt
  app/api/unsubscribe         POST: token-based opt-out
  app/api/automation/…        signed inbound call from n8n (follow-up schedule)
  app/api/admin/…             login, logout, leads, viewings (confirm/cancel), retry, follow-ups, CSV export
  lib/concierge               parser, matcher, conversation engine, Groq adapter (with PII redaction)
  lib/domain                  schemas, qualification rules, lifestyle tags, statuses
  lib/leads                   services: capture, viewing submit/decide, unsubscribe, follow-ups
  lib/email                   branded templates, delivery (mock / SMTP / n8n) with the demo guard
  lib/automation              HMAC signing, n8n dispatcher, inbound verification, run orchestration
  lib/db                      migrations, SQLite repository (parameterised SQL), server-only accessor
  lib/auth, lib/security      bcrypt, sessions, API guard, rate limiting, same-origin (CSRF) checks
automation/workflows/         six n8n workflow JSON files (generated)
scripts/                      db setup, admin, seed, reset, follow-ups, images, mock n8n, workflow builder, n8n verify
tests/unit, tests/integration, tests/e2e
```

**Pipeline.** The client generates a UUID submission key per form, and retries reuse it. The server
validates with the same zod schema as the client. One transaction writes the data plus the emails and
n8n events it implies, and a receipt is returned only after the commit. Delivery runs after the
response, with emails and events independent of each other. Each item is claimed atomically, then sent
or simulated:

- 5xx and network errors are retried 3 times with backoff.
- A timeout is recorded as **unknown**, never success.
- Everything is logged and retryable from the dashboard.

Automation failures never lose or alter a lead.

**Security baseline.** CSP and conservative headers (`next.config.ts`), `X-Robots-Tag: noindex` plus robots
metadata on every page, strict schemas with length limits, parameterised SQL, escaped LIKE patterns, honeypot,
per-IP rate limits (in-memory: fine for one local process, not for a hosted multi-instance deployment), same-origin
checks on every POST/PATCH, no client-side secrets, and no PII in logs or outbox rows. `npm audit`: 0 known vulnerabilities.

## Image provenance

The 15 files in `public/images` were **supplied by the project owner** (`AUREL_ESTATES_IMAGES.zip`); their
mapping is documented in [`IMAGE_ASSETS.md`](IMAGE_ASSETS.md). Per that guide they are **original AI-generated
illustrative concepts for fictional listings, not photographs of actual properties**, and each exterior/interior
pair is coordinated in style but is not a verified view of the same building. They are used byte-for-byte as supplied.

| Use | File | Size |
|---|---|---|
| Home hero | `images/hero/hero-estate.webp` | 1672×941 |
| About section | `images/about/about-estates.webp` | 1448×1086 |
| Each listing (exterior, then interior) | `images/properties/<slug>-exterior.webp`, `<slug>-interior.webp` | 1448×1086 |
| Logo | `images/brand/aurel-logo.png` | 1254×1254 |

How they are presented:

- **Aspect ratio.** Every frame matches its image's native ratio: 4:3 for listings and About, and 1672:941 for the hero.
  Nothing is cropped or stretched. The hero is never wider than its 1672 px source; on phones the headline sits below the image.
  An end-to-end test measures each rendered frame against the image's natural ratio.
- **Quality.** Screens 768 px and wider get quality 90 WebP at up to full source size. Phones get quality 65, capped at 1080 px
  (`src/components/ResponsiveImage.tsx`, `<picture>` via `getImageProps`); the phone hero is 74 KB instead of 158 KB. Nothing is enlarged beyond source size.
- **Labelling.** Images are captioned *AI-generated concept image*; listings are tagged *Demo listing*. Alt text describes what each image shows.
- **Logo.** The full logo has forest-green lettering, so it appears only on ivory: the footer plaque, the About section and admin sign-in.
  In the forest navigation bar only the logo's gold "A" mark is shown, framed by CSS from the same unaltered file,
  beside the name set in type. The favicon and Apple touch icon are derived from that mark by `scripts/build-icons.mjs`.
- **Tests.** Unit tests check that all 15 files listed in `IMAGE_ASSETS.md` exist at their stated sizes, and that each listing uses its own pair.

## Known limitations

- SQLite is a local file. A hosted deployment needs the Supabase/Postgres adapter, RLS migrations and Supabase Auth (not built).
- Rate limits and the concierge history are per-process and per-tab respectively.
- Google Sheets and SMTP inside n8n have not been exercised against live services (no credentials used). Resend and Groq status: see docs/QA-REPORT.md.
- Email images and links point at `APP_URL` (localhost). Gmail cannot load images from localhost, so received demo emails show text and layout but not photos until the site has a public URL.
- Email open and click tracking is not implemented (privacy by default). "Sent" means accepted by the SMTP server or n8n, not delivered to an inbox.
- Current n8n releases need Node 22–24. n8n 1.123 declares Node 20 support, but its `isolated-vm` dependency
  needs Node 22, so the local n8n check used a portable Node 22 kept outside this project.
- Lighthouse performance numbers from this machine are unreliable (CPU benchmark index ≈274; Lighthouse treats <1000 as unreliable).
- The privacy page is a draft for founder review, not legal advice.

## Deployment: not authorized

See section 12 of `AUREL_ESTATES_MASTER.md`. Nothing has been pushed, deployed, purchased or emailed.
