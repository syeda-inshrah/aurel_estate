/**
 * Seed clearly fictional demo data through the same services the website uses,
 * so tiers, emails and automation history are real outputs of the app.
 * Idempotent: fixed submission keys. Never sends anything: email is forced to the
 * local mock outbox and n8n events are recorded as simulated.
 */
import "./load-env";
import { readAutomationConfig } from "../src/lib/automation/dispatch";
import { dispatchQueued } from "../src/lib/automation/run";
import { readEmailConfig } from "../src/lib/config";
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";
import { addDays, todayInTexas } from "../src/lib/domain/format";
import { leadCaptureSchema } from "../src/lib/domain/lead-capture";
import { viewingSchema } from "../src/lib/domain/viewing";
import { captureLead, decideViewing, submitViewing } from "../src/lib/leads/service";

const deps = {
  email: { ...readEmailConfig(), transport: "mock" as const },
  automation: { ...readAutomationConfig(), mode: "simulate" as const },
};
const key = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);
const today = todayInTexas();

const CAPTURES = [
  { n: 101, ago: 6, name: "Avery Demo", email: "avery.demo@example.com", prefs: { city: "Austin", maxBudget: 1_400_000, minBedrooms: 3 }, timeline: "1-3m", lifestyle: ["outdoor-living", "entertaining"], marketing: true },
  { n: 102, ago: 5, name: "Morgan Sample", email: "morgan.sample@example.com", prefs: { city: "any", maxBudget: 2_000_000, type: "House" }, timeline: "asap", lifestyle: ["pool", "views"], marketing: true, phone: "+1 512 555 0142" },
  { n: 103, ago: 4, name: "Quinn Placeholder", email: "quinn.placeholder@example.org", prefs: { city: "Dallas" }, timeline: "browsing", lifestyle: ["city-living"], marketing: false },
  { n: 104, ago: 1, name: "Taylor Fictional", email: "taylor.fictional@example.net", prefs: { city: "Houston", maxBudget: 600_000, type: "Condo" }, timeline: "6-12m", lifestyle: ["low-maintenance"], marketing: true },
] as const;

const VIEWINGS = [
  { n: 201, ago: 3, propertyId: "AE-006", name: "Morgan Sample", email: "morgan.sample@example.com", d: 5, w: "morning", budget: 1_900_000, timeline: "asap", decide: "confirm" },
  { n: 202, ago: 2, propertyId: "AE-003", name: "Riley Example", email: "riley.example@example.org", d: 8, w: "midday", timeline: "3-6m", decide: null },
  { n: 203, ago: 2, propertyId: "AE-004", name: "Casey Placeholder", email: "casey.placeholder@example.net", d: 2, w: "morning", budget: 500_000, timeline: "1-3m", decide: "cancel" },
  { n: 204, ago: 0, propertyId: "AE-005", name: "Jamie Fictional", email: "jamie.fictional@example.com", d: 12, w: "afternoon", budget: 750_000, decide: null },
] as const;

async function main() {
  const repo = createRepository(openDatabase(resolveDbPath()));
  let created = 0;
  for (const c of CAPTURES) {
    const input = leadCaptureSchema.parse({
      submissionKey: key(c.n), name: c.name, email: c.email, phone: "phone" in c ? c.phone : undefined, prefs: c.prefs,
      timeline: c.timeline, lifestyle: c.lifestyle, consent: true, marketingConsent: c.marketing,
    });
    const r = captureLead(repo, input, daysAgo(c.ago));
    if (!r.duplicate) created++;
    await dispatchQueued(repo, r.queued, deps);
  }
  for (const v of VIEWINGS) {
    const input = viewingSchema().parse({
      submissionKey: key(v.n), propertyId: v.propertyId, name: v.name, email: v.email, preferredDate: addDays(today, v.d), timeWindow: v.w,
      budgetUsd: "budget" in v ? v.budget : undefined, timeline: "timeline" in v ? v.timeline : undefined,
      preferences: "Sample demo inquiry", notes: "Fictional seed data", consent: true,
    });
    const r = submitViewing(repo, input, daysAgo(v.ago));
    if (!r.duplicate) {
      created++;
      await dispatchQueued(repo, r.queued, deps);
    }
    // Decisions apply to the request whether it is new or already present, but only while it is pending.
    if (v.decide && r.viewing.status === "pending") {
      const d = decideViewing(repo, r.viewing.id, v.decide, v.decide === "confirm" ? "An advisor will meet you at the front gate." : "The home is unavailable that day; please choose another date.");
      if ("queued" in d) await dispatchQueued(repo, d.queued, deps);
    }
  }
  const st = repo.stats();
  console.log(
    `Demo data: ${created} new submissions (${CAPTURES.length + VIEWINGS.length - created} already present).\n` +
      `Leads ${st.leads.total} (hot ${st.leads.byTier.hot ?? 0}, warm ${st.leads.byTier.warm ?? 0}, cold ${st.leads.byTier.cold ?? 0}), ` +
      `viewings ${st.viewings.total}, emails ${st.emails.total} (mock outbox, nothing sent), n8n events ${st.jobs.total} (simulated).`,
  );
  repo.db.close();
}
main();
