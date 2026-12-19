# Aurel Estates: QA report (17 December 2026)

All results below were produced on the development machine (WSL2 Ubuntu 22.04, Node 20.20.0, 4 CPU cores, about 3 GB RAM).
Nothing was deployed.

## Cinematic scroll motion (18 Dec 2026, latest)

GSAP 3.15 + ScrollTrigger (free "no charge" licence), loaded after the page is interactive.
Controller: `src/components/motion/ScrollMotion.tsx`. Markup stays server-rendered, and nothing is
hidden by CSS. Content already on screen when the motion loads is left alone.

| Effect | Where | How |
|---|---|---|
| Hero: forest veil lifts, photo settles from 1.1×, slow parallax, headline lifts on scroll | Home | CSS intro + scrubbed ScrollTrigger |
| Word-by-word heading reveal | Home headings, hero, related homes | `RevealWords` masks; CSS in the hero, ScrollTrigger below |
| Staggered card entrance | Featured, listing, related homes, "How it works", features | `ScrollTrigger.batch` |
| Image zoom on hover (1.045, 1.4 s) | All property cards, showcase | CSS `scale`, composes with parallax |
| Horizontal showcase of all six homes, pinned, with progress line | Home, ≥768 px | Pin + scrub; native swipe row with snap on phones and with reduced motion; keyboard focus scrolls the card into view |
| Scroll-driven image wipe and parallax | About image, featured large card | Scrubbed clip-path / translate |
| Staged panels | Property details (header, gallery, key facts row by row), viewing request page | CSS `.intro` |
| Footer hairline draws in, columns rise; buttons get a sweeping fill on hover | Site-wide | Timeline + CSS |

Reduced motion: no GSAP effects, no pinning, CSS entrances finish instantly with no delay, hover zoom off.

Verified visually in Chromium: hero frames at 300/800/1300/2600 ms, featured, showcase at 3 scroll
positions, About wipe, footer, hover, detail and viewing intros, mobile 390 px (no horizontal
overflow, swipe row aligned to margins). No console errors.

Tests: lint 0, typecheck 0, Vitest 117/117, build OK, Playwright 41/41 on the motion build, plus
2 new motion tests (desktop pin and nothing left hidden; reduced motion: no pin, all content visible).

## Integrations configuration (18 Dec 2026)

| Item | Result |
|---|---|
| Groq replaces Gemini (`src/lib/concierge/ai.ts`) | Unit tests 6/6 (mocked HTTP: strict JSON schema on gpt-oss models, JSON-object fallback on HTTP 400, redaction, validation, timeouts). **Live: pending your API key** |
| Resend SMTP (`.env.local`) | Configured: smtp.resend.com:465 TLS, user `resend`. **Live: pending your API key**. Without the key, delivery stops before contacting Resend (verified) |
| Demo guard | `DEMO_TEST_RECIPIENT=axonvia@gmail.com`, `DEMO_MODE=true`. New second check before sending, plus a one-recipient SMTP envelope. Integration test: a malformed test-inbox setting is blocked |
| Local n8n with `.env.local` secrets | New secrets generated. `npm run n8n:local -- import` updates the six workflows in place (run twice, no duplicates). `verify:n8n`: **13/13** |
| Live journey (`npm run journey:live`), without keys | Lead captured (Warm 45) → viewing pending → re-qualified Hot 70 → confirmed. **8/8 n8n events delivered** to live n8n. 4 emails failed as expected ("SMTP_PASS is not configured") and can be retried |
| Database backup | Moved to `backups/` (gitignored, owner-only permissions) |
| Regression | Lint 0, typecheck 0, Vitest **117/117**, build OK, Playwright **41/41** (e2e forces mock email, no AI key and simulated n8n, so tests never contact real services) |

## AI-powered upgrade: final results

This covers the concierge, lead qualification, viewing workflow, email, n8n and dashboard upgrade. Every
check below was run on the final code.

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | 0 problems |
| Typecheck | `npm run typecheck` | 0 errors |
| Unit + integration | `npm test` | 10 files, **114/114 passed** |
| Production build | `npm run build` | Compiled successfully |
| End to end (browser) | `npm run test:e2e` | **41/41 passed** |
| Dependency audit | `npm audit` | 0 vulnerabilities (added: `nodemailer` 10.6.7; dev: `smtp-server` 3.22.0 and types) |
| Live n8n 1.123.110 (local, 127.0.0.1) | `npm run verify:n8n` | **13/13**, in two consecutive runs (see below) |
| Live n8n follow-up schedule | `n8n execute` against a throwaway app | Signed call accepted; 1 follow-up queued, then 0 on the second run |

**Covered by tests:**

- **Concierge:**
  - parsing of location, type, budget, bedrooms, lifestyle, timeline and intents
  - lifestyle orders but never filters
  - no-match fallback with user-chosen relaxations
  - never recommends a home outside the catalogue, even for hostile input
  - contact requests lead to capture
- **Conversational lead capture:**
  - field validation and the consent requirement
  - honeypot and cross-origin refusal
  - contact details are never sent to the concierge API or kept in tab storage (checked in the browser)
- **Qualification:** thresholds, the browsing cap, reasons that sum to the score, and no protected
  characteristic among the inputs.
- **Leads:** merged by email; consent is never revoked by a later submission without opt-in.
- **Viewings:**
  - stored as *Pending confirmation*, with no wording that suggests an appointment
  - duplicate prevention (same submission, and an open request for the same home and email)
  - allowed and refused status transitions (409)
- **Admin:**
  - confirmation email with the advisor's note
  - real counts and the lead's reasons
  - confirm-viewing flow and sandboxed email preview
  - filters, both CSV exports and status changes
  - every new page and API refuses access without a session
- **Email:**
  - mock outbox
  - real SMTP delivery to a **local** SMTP server, redirected to the test inbox, with `List-Unsubscribe`
    on marketing email only
  - demo-guard block
  - generic error text (provider messages and credentials never stored), timeout recorded as unknown
  - consent re-checked at send time
  - HTML escaping
- **Consent:**
  - unsubscribe is idempotent and skips queued marketing email
  - the unsubscribe page needs a click
  - one follow-up per opted-in lead, never after a viewing or unsubscribing
- **n8n against the mock workflows:**
  - per-event routing and signed requests
  - delivered, duplicate, bounded retries then failed, flaky recovery, timeout recorded as unknown,
    4xx without retry, wrong secret
  - misconfiguration fails safely
  - *n8n down: emails still sent and the lead kept*
  - retry-all-failed
  - stale-work recovery
  - inbound signature, nonce replay, separate secret, body limit
- **Privacy:** webhook payloads never contain phone numbers or notes; contact details appear only in
  `lead.captured`; AI text is redacted of emails and phone numbers.
- **Database:** migration 2 runs on version-1 data (one lead per email, viewings linked, old states
  mapped), is idempotent, and passes the foreign-key check.
- **Accessibility:** axe-core WCAG 2.1 A/AA with no serious or critical violations on all public pages,
  the unsubscribe page, and all eight admin views (overview, leads, lead, viewings, viewing, emails,
  email, automation).
- **Layout:** no horizontal overflow on admin pages at 390 px.

**Live n8n notes.**

- All six workflows imported, and workflows 1–5 activated without edits.
- On the very first run after n8n started, one `lead.qualified` event got no reply within 8 s. The app
  recorded it as *Unknown (timed out)*, as designed, and it did not recur.
- Defect found and fixed: the follow-up workflow used `new URL()`, which n8n's Code sandbox does not
  provide. It now validates the app URL with a strict pattern; re-verified.

**Not verified (no credentials used, by design):**

- Gemini live API
- sending through a real SMTP provider
- Google Sheets writes
- SMTP sending inside n8n

**Defects found and fixed during this upgrade:**

1. The concierge asked the lifestyle question even when no home matched. It now goes straight to the no-match options.
2. "Widen my search" re-asked the lifestyle question. It now shows homes immediately.
3. Lifestyle reasons read "Suits your interest in pool". They now use full phrases ("a pool").
4. Admin overview tables pushed the page 20 px wider than a 390 px phone (grid items without `min-w-0`). Fixed.
5. The n8n follow-up workflow failed on `new URL()` in the Code sandbox (see above).

New screenshots: `admin-overview-1440.png`, `admin-overview-390.png`, `admin-lead-1440.png`, `admin-viewing-1440.png`,
`admin-email-1440.png` and `admin-automation-1440.png` in `docs/screenshots/`.

## Earlier results (before the AI upgrade)


| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | 0 problems |
| Typecheck | `npm run typecheck` | 0 errors |
| Unit + integration | `npm test` | 7 files, **73/73 passed** |
| Production build | `npm run build` | Compiled successfully, no warnings |
| End to end | `npm run test:e2e` (production build) | **33/33 passed** |
| Dependency audit | `npm audit` | 0 vulnerabilities |
| Live n8n (1.123.110, local) | `npm run verify:n8n` | **6/6 passed**, plus app → n8n → *Email previewed* |

End-to-end coverage: home CTAs and disclosure; mobile menu (open, Escape, focus return); skip link; filters with
URL sync, sort, search, reset, empty state and malformed parameters; property detail, gallery, related homes and 404;
the concierge (spec's exact match and no-match with user-chosen relaxation, session persistence, start over); the
viewing form (error summary, preserved values, sample data, double-click stored once, replayed key returns the
original receipt, cross-origin 403); admin (redirects and 401 without a session, forged cookie, wrong password,
live counts, detail, status change persisted, invalid status 422, unknown id 404, CSV, logout); public pages never
showing lead data; axe-core WCAG 2.1 A/AA on 8 pages with no serious or critical violations; no horizontal overflow
at 360/390/768/1024/1440 px; responsive `srcset`/`sizes` and lazy loading; `prefers-reduced-motion`.

## Lighthouse 12.8.2 (local production build, after fixes)

| Page | Device | Perf | A11y | Best practices | SEO* | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| Home | mobile | 86 | 100 | 100 | 66 | 3.4 s | 0 | 230 ms |
| Home | desktop | 100 | 100 | 100 | 66 | 0.7 s | 0 | 10 ms |
| Properties | mobile | 79 | 100 | 100 | 66 | 1.2 s | 0 | 880 ms |
| Properties | desktop | 98 | 100 | 100 | 66 | 0.8 s | 0.001 | 100 ms |
| Detail | mobile | 89 | 100 | 100 | 66 | 2.3 s | 0 | 380 ms |
| Detail | desktop | 99 | 100 | 100 | 66 | 0.8 s | 0.003 | 60 ms |
| Concierge | mobile | 90 | 100 | 100 | 63 | 2.1 s | 0 | 380 ms |
| Concierge | desktop | 99 | 100 | 100 | 63 | 0.9 s | 0 | 50 ms |

\* SEO is capped on purpose: every page sends `noindex` because this is a fictional demo. That is the only failed SEO audit.

**Caveat:** Lighthouse reported a CPU benchmark index of about 500–750 on this machine, below the ~1000 it treats as
reliable. Mobile TBT in particular is inflated. The properties and detail rows were measured before the font change,
which later removed the remaining layout shift. Re-measure on representative hardware before quoting scores.

Fixes made because of these measurements: the image optimizer serves WebP only (on-demand AVIF encoding delayed the
hero LCP to about 5 s), the concierge's opening question is server-rendered, and fonts moved to `next/font/local`
with metric-matched fallbacks (concierge CLS went from 0.122 to 0).

## Defects found and fixed during QA

1. Webhook retries in the same second produced identical signatures, which a receiver's replay protection rejected. Fixed with a per-request nonce in the signed material.
2. The logo link's accessible name did not contain its visible text (WCAG 2.5.3). Fixed.
3. The webhook URL rule rejected `http://localhost` under `next start`. Now plain http is allowed only for loopback hosts.
4. React lint issues (a component defined during render; setState in effects). Fixed.
5. The concierge parser ignored "any type" and "any city" outside their own question. Fixed and tested.
6. Dev-only `vitest@3` advisories. Upgraded to the patched `4.1.12`.

## Supplied image assets (later on 17 December 2026)

The owner's 15 assets replaced the placeholder illustrations. These checks were added:
- unit tests: every file in `IMAGE_ASSETS.md` exists at its stated size, and each listing maps to its own exterior/interior pair
- e2e: rendered frames match each image's native ratio on home, properties, a detail page and the viewing page
- e2e: the full logo appears on an ivory surface

Lighthouse 12.8.2 was re-run with the supplied images (quality 90, WebP, native ratios):

| Page | Device | Perf | A11y | Best practices | LCP | CLS | TBT | Transfer |
|---|---|---|---|---|---|---|---|---|
| Home | mobile | 61 | 100 | 100 | 4.6 s | 0 | 780 ms | 730 KB |
| Home | desktop | 96 | 100 | 100 | 1.3 s | 0 | 90 ms | 1009 KB |
| Properties | mobile | 73 | 100 | 100 | 2.3 s | 0 | 1340 ms | 907 KB |
| Properties | desktop | 72 | 100 | 100 | 1.6 s | 0 | 450 ms | 714 KB |
| Detail | mobile | 71 | 100 | 100 | 4.8 s | 0 | 480 ms | 922 KB |
| Detail | desktop | 98 | 100 | 100 | 1.1 s | 0 | 0 ms | 811 KB |

The CPU benchmark varied from 170 to 3403 between these runs. Treat the scores as rough, especially TBT; the
properties-desktop row ran at index 170. Accessibility, best practices and layout stability did not change.
Mobile LCP rose with the heavier real imagery. If faster mobile loads matter more than maximum fidelity, the
cheapest lever is quality 75 for the hero and cards on small screens. That is a trade-off for the owner to decide.
The earlier table above predates the supplied images.

## Mobile image optimization (17 December 2026)

Large photographs now use `<picture>` (`src/components/ResponsiveImage.tsx`, built on `getImageProps`).
- From 768 px wide: quality 90 at up to the full 1672 px source, as before.
- Below 768 px: quality 65, capped at 1080 px wide.

The browser downloads only the variant that matches. An e2e test confirms a 390 px viewport fetches only `q=65`
and a 1440 px viewport only `q=90`.

| Measured | Before | After |
|---|---|---|
| Hero at 828 px (phone size) | 158 KB (q90) | **74 KB** (q65), 53% smaller |
| Home, mobile total transfer | 730 KB | **615 KB** |
| Detail, mobile total transfer | 922 KB | **727 KB** |
| Hero at 1672 px (desktop) | 529 KB (q90) | unchanged |
| Detail, mobile (only run on a usable benchmark, index 810) | perf 71, LCP 4.8 s | perf 79, LCP 3.4 s |

Other Lighthouse runs in this session hit a CPU benchmark index of 226–524 while the Windows host was under load
(TBT up to 15 s with no JavaScript change), so those scores are not reported as results. Re-measure on quiet,
representative hardware.

## Screenshots

`docs/screenshots/`: home at 360/390/768/1024/1440 px, plus full pages for home, properties, detail, viewing and concierge results (1440 px), and properties at 390 px.
These are regenerated by `npm run test:e2e`.
