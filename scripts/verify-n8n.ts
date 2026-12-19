/**
 * Live check of a running n8n with the five imported webhook workflows active.
 * Uses a throwaway SQLite file and the app's real services and dispatcher.
 * Sends only fictional data, and only to N8N_WEBHOOK_BASE_URL (localhost or https).
 * Email goes through the n8n email-delivery workflow, which previews unless the
 * n8n owner has set AUREL_EMAIL_MODE=test.
 *
 *   N8N_WEBHOOK_BASE_URL=http://127.0.0.1:5678/webhook N8N_WEBHOOK_SECRET=... npm run verify:n8n
 */
import "./load-env";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { processJob, readAutomationConfig, webhookUrl } from "../src/lib/automation/dispatch";
import { dispatchQueued } from "../src/lib/automation/run";
import { newNonce, signPayload } from "../src/lib/automation/sign";
import { readEmailConfig } from "../src/lib/config";
import { createRepository, openDatabase } from "../src/lib/db/sqlite";
import { addDays, todayInTexas } from "../src/lib/domain/format";
import { leadCaptureSchema } from "../src/lib/domain/lead-capture";
import { viewingSchema } from "../src/lib/domain/viewing";
import { captureLead, decideViewing, submitViewing } from "../src/lib/leads/service";

const results: [string, boolean, string][] = [];
const check = (name: string, ok: boolean, detail: string) => {
  results.push([name, ok, detail]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  (${detail})`);
};

async function main() {
  const automation = { ...readAutomationConfig({ ...process.env, AUTOMATION_MODE: "webhook" }), backoffMs: [200, 400] };
  if (!webhookUrl(automation, "lead.captured") || !automation.secret) throw new Error("Set N8N_WEBHOOK_BASE_URL (localhost or https) and N8N_WEBHOOK_SECRET.");
  // Demo guard stays on; with no test inbox the app itself blocks real delivery, so use n8n preview.
  const email = { ...readEmailConfig(), transport: "n8n" as const, demoMode: true, testRecipient: "preview-only@example.com" };
  const deps = { automation, email };

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurel-n8n-verify-"));
  const repo = createRepository(openDatabase(path.join(dir, "verify.db")));
  const jobs = (event: string) => repo.listJobs({ eventType: event as never });

  // 1 + 2: concierge capture → lead.captured, lead.qualified
  const cap = captureLead(repo, leadCaptureSchema.parse({
    submissionKey: randomUUID(), name: "Verify Demo", email: "verify.demo@example.com", prefs: { city: "Austin", maxBudget: 1_500_000 },
    timeline: "asap", lifestyle: ["outdoor-living"], consent: true, marketingConsent: false,
  }));
  await dispatchQueued(repo, cap.queued, deps);
  const captured = jobs("lead.captured")[0];
  check("lead capture workflow accepted the lead", captured?.state === "delivered", `state=${captured?.state} result=${captured?.result} ${captured?.lastErrorSafe ?? ""}`);
  const qualified = jobs("lead.qualified")[0];
  check("qualification workflow reported the tier", qualified?.state === "delivered" && qualified.result === `qualified-${cap.lead.tier}`, `state=${qualified?.state} result=${qualified?.result} ${qualified?.lastErrorSafe ?? ""}`);
  const welcome = repo.listEmails({ template: "welcome" })[0];
  check("email workflow previewed the welcome email (not sent)", welcome?.state === "previewed", `state=${welcome?.state} ${welcome?.lastErrorSafe ?? ""}`);

  // 3: viewing request → viewing.requested + ack + admin email; becomes Hot → admin.alert
  const view = submitViewing(repo, viewingSchema().parse({
    submissionKey: randomUUID(), propertyId: "AE-002", name: "Verify Demo", email: "verify.demo@example.com", phone: "+1 512 555 0100",
    preferredDate: addDays(todayInTexas(), 3), timeWindow: "morning", budgetUsd: 1_500_000, timeline: "asap", consent: true,
  }));
  if (view.duplicate) throw new Error("unexpected duplicate");
  await dispatchQueued(repo, view.queued, deps);
  const requested = jobs("viewing.requested")[0];
  check("viewing workflow accepted a pending request", requested?.state === "delivered", `state=${requested?.state} ${requested?.lastErrorSafe ?? ""}`);
  const ack = repo.listEmails({ template: "viewing-ack" })[0];
  check("viewing acknowledgement previewed", ack?.state === "previewed", `state=${ack?.state}`);
  const alert = jobs("admin.alert")[0];
  check("admin notification workflow handled the Hot alert", alert?.state === "delivered" && alert.result === "previewed", `tier=${repo.getLead(cap.lead.id)?.tier} state=${alert?.state} result=${alert?.result}`);

  // 4: admin confirms → viewing.confirmed + confirmation email
  const d = decideViewing(repo, view.viewing.id, "confirm", null);
  if ("queued" in d) await dispatchQueued(repo, d.queued, deps);
  const confirmed = jobs("viewing.confirmed")[0];
  check("viewing workflow accepted the confirmation", confirmed?.state === "delivered", `state=${confirmed?.state}`);

  // Idempotency: re-sending a processed event reports duplicate.
  repo.recordJobAttempt(captured.id, "unknown", null, "simulated lost reply");
  const again = await processJob(repo, captured.id, automation, fetch, { retryable: ["unknown"] });
  check("retry of a processed event reports duplicate", again?.state === "duplicate", `state=${again?.state}`);

  // Wrong secret.
  const extra = captureLead(repo, leadCaptureSchema.parse({ submissionKey: randomUUID(), name: "Other Demo", email: "other.demo@example.com", consent: true }));
  const wrongJob = extra.queued.jobIds[0];
  const wrong = await processJob(repo, wrongJob, { ...automation, secret: "not-the-real-secret" }, fetch);
  check("wrong secret rejected", wrong?.state === "failed" && /401/.test(wrong.error ?? ""), `${wrong?.error}`);

  // Raw requests: invalid payload, replay, tampering, stale timestamp.
  const url = webhookUrl(automation, "lead.captured")!;
  const sign = (body: string, ts = Math.floor(Date.now() / 1000), nonce = newNonce()) => ({
    "content-type": "application/json", "x-aurel-timestamp": String(ts), "x-aurel-nonce": nonce, "x-aurel-signature": signPayload(automation.secret!, ts, nonce, body),
  });
  const bad = JSON.stringify({ eventId: randomUUID(), eventType: "lead.captured", idempotencyKey: "verify:bad", lead: { id: "nope" } });
  const r0 = await fetch(url, { method: "POST", headers: sign(bad), body: bad });
  check("invalid payload rejected", r0.status === 422, `status=${r0.status}`);
  const body = JSON.stringify({ eventId: randomUUID(), eventType: "lead.captured", idempotencyKey: `verify:${randomUUID()}`, lead: { id: randomUUID(), reference: "AEL-VERIFY", name: "Replay Demo", email: "replay@example.com", source: "concierge" } });
  const headers = sign(body);
  const r1 = await fetch(url, { method: "POST", headers, body });
  const r2 = await fetch(url, { method: "POST", headers, body });
  check("identical signed request replayed is rejected", r1.status === 200 && r2.status === 401, `first=${r1.status} replay=${r2.status}`);
  const r3 = await fetch(url, { method: "POST", headers: { ...headers, "x-aurel-nonce": newNonce() }, body: body.replace("Replay Demo", "Tampered") });
  check("tampered body rejected", r3.status === 401, `status=${r3.status}`);
  const r4 = await fetch(url, { method: "POST", headers: sign(body, Math.floor(Date.now() / 1000) - 3600), body });
  check("stale timestamp rejected", r4.status === 401, `status=${r4.status}`);

  repo.db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  const failed = results.filter((r) => !r[1]).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
