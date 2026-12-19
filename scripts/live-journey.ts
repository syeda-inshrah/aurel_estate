/**
 * End-to-end check of the configured integrations, using the real settings in .env.local:
 * concierge AI (Groq) → saved search (lead capture) → viewing request → admin confirms → emails + n8n.
 *
 *   npm run journey:live
 *
 * Uses one clearly fictional buyer per run (live-test+<time>@aurel-estates.example). With DEMO_MODE on,
 * every email is redirected to DEMO_TEST_RECIPIENT, so expect about four messages in that inbox.
 * The data is written to the local database and stays visible in /admin. Nothing secret is printed.
 */
import "./load-env";
import { randomUUID } from "node:crypto";
import { readAutomationConfig } from "../src/lib/automation/dispatch";
import { dispatchQueued } from "../src/lib/automation/run";
import { aiConfigured, extractWithAI } from "../src/lib/concierge/ai";
import { readEmailConfig } from "../src/lib/config";
import { createRepository, openDatabase, resolveDbPath } from "../src/lib/db/sqlite";
import { addDays, todayInTexas } from "../src/lib/domain/format";
import { leadCaptureSchema } from "../src/lib/domain/lead-capture";
import { viewingSchema } from "../src/lib/domain/viewing";
import { captureLead, decideViewing, submitViewing, type Queued } from "../src/lib/leads/service";

const email = readEmailConfig();
const automation = readAutomationConfig();
const repo = createRepository(openDatabase(resolveDbPath()));
let problems = 0;
const line = (ok: boolean | null, label: string, detail = "") => {
  if (ok === false) problems++;
  console.log(`${ok === null ? "SKIP" : ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

async function report(step: string, queued: Queued) {
  await dispatchQueued(repo, queued, { email, automation });
  for (const id of queued.emailIds) {
    const m = repo.getEmail(id)!;
    const good = email.transport === "mock" ? m.state === "mocked" : ["sent", "previewed"].includes(m.state);
    line(good, `${step}: email "${m.subject}"`, `${m.state}${m.lastErrorSafe ? `: ${m.lastErrorSafe}` : ""}`);
  }
  for (const id of queued.jobIds) {
    const j = repo.getJob(id)!;
    const good = automation.mode === "simulate" ? j.state === "simulated" : ["delivered", "duplicate"].includes(j.state);
    line(good, `${step}: n8n ${j.eventType}`, `${j.state}${j.result ? ` ${j.result}` : ""}${j.lastErrorSafe ? `: ${j.lastErrorSafe}` : ""}`);
  }
}

async function main() {
  console.log(`Email: ${email.transport}${email.transport === "smtp" ? ` via ${email.smtp.host}` : ""}; demo mode ${email.demoMode ? "ON" : "OFF"}; test inbox ${email.testRecipient ? "set" : "NOT set"}`);
  console.log(`n8n: ${automation.mode}; AI: ${aiConfigured() ? `Groq ${process.env.GROQ_MODEL}` : "not configured (rule-based)"}\n`);
  if (!email.demoMode) throw new Error("Refusing to run with DEMO_MODE off: this script must only email the test inbox.");

  // 1. Concierge AI (only the fictional search text is sent).
  const msg = "A house in Austin under 1.6 million with 4 bedrooms and a pool, buying in the next couple of months";
  if (aiConfigured()) {
    const t0 = Date.now();
    const out = await extractWithAI(msg);
    const ok = out?.prefs.city === "Austin" && out.prefs.minBedrooms === 4 && out.prefs.maxBudget === 1_600_000;
    line(ok, "Groq understood the search", out ? `${JSON.stringify(out)} in ${Date.now() - t0} ms` : "no usable answer; the concierge would fall back to rules");
  } else line(null, "Groq", "GROQ_API_KEY not set");

  // 2. Saved search with consent → welcome email, lead.captured, lead.qualified.
  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const buyer = { name: "Live Test Buyer", email: `live-test+${stamp}@aurel-estates.example` };
  const cap = captureLead(repo, leadCaptureSchema.parse({
    submissionKey: randomUUID(), ...buyer, prefs: { city: "Austin", maxBudget: 1_600_000, minBedrooms: 4, type: "House" },
    timeline: "1-3m", lifestyle: ["pool"], consent: true, marketingConsent: false,
  }));
  line(true, "lead captured", `tier ${cap.lead.tier}, score ${cap.lead.score}`);
  await report("capture", cap.queued);

  // 3. Viewing request → pending, acknowledgement + desk notification.
  const today = todayInTexas();
  const v = submitViewing(repo, viewingSchema().parse({
    submissionKey: randomUUID(), propertyId: "AE-001", ...buyer, preferredDate: addDays(today, 6), timeWindow: "morning",
    budgetUsd: 1_600_000, timeline: "1-3m", preferences: "Pool, 4 bedrooms", notes: "Automated live integration test (fictional buyer)", consent: true,
  }));
  if (v.duplicate) throw new Error("unexpected duplicate");
  line(v.viewing.status === "pending", "viewing request stored as pending", v.viewing.reference);
  await report("viewing", v.queued);
  const lead = repo.getLead(v.viewing.leadId ?? cap.lead.id)!;
  line(lead.tier === "hot", "lead re-qualified after the viewing request", `${lead.tier}, score ${lead.score}`);

  // 4. Admin confirms → confirmation email, viewing.confirmed.
  const d = decideViewing(repo, v.viewing.id, "confirm", "Live integration test: confirmed by script");
  if ("error" in d) throw new Error(d.error);
  line(d.viewing.status === "confirmed", "viewing confirmed");
  await report("confirm", d.queued);

  console.log(`\n${problems ? `${problems} problem(s).` : "All steps passed."} See /admin/leads/${lead.id}`);
  if (email.transport === "smtp" && !problems) console.log(`Check ${email.testRecipient} for the messages (and the spam folder).`);
  process.exitCode = problems ? 1 : 0;
}

main().catch((e) => {
  console.error("Stopped:", (e as Error).message);
  process.exitCode = 1;
});
