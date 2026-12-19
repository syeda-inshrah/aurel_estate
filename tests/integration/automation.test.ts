import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { processJob, readAutomationConfig, validateWebhookUrl, webhookUrl, type AutomationConfig } from "@/lib/automation/dispatch";
import { verifyInbound } from "@/lib/automation/inbound";
import { dispatchQueued, retryAllFailed } from "@/lib/automation/run";
import { newNonce, signPayload, verifySignature } from "@/lib/automation/sign";
import { deliverEmail } from "@/lib/email/deliver";
import { captureLead, submitViewing } from "@/lib/leads/service";
import { captureInput, mockEmail, tempRepo, validInput } from "./helpers";

const PORT = 5791;
const SECRET = "local-test-secret-not-real";
const BASE = `http://127.0.0.1:${PORT}/webhook`;
let mock: ChildProcess;

const control = (p: string, body?: unknown) => fetch(`http://127.0.0.1:${PORT}${p}`, { method: body === undefined ? "GET" : "POST", body: body === undefined ? undefined : JSON.stringify(body) });
const setMode = (mode: string) => control("/__mode", { mode });
const received = async () => ((await (await control("/__state")).json()) as { received: { path: string; payload: Record<string, unknown> }[] }).received;

const cfg = (over: Partial<AutomationConfig> = {}): AutomationConfig => ({
  mode: "webhook", baseUrl: BASE, secret: SECRET, timeoutMs: 800, maxAttempts: 3, backoffMs: [20, 40], ...over,
});

beforeAll(async () => {
  mock = spawn(process.execPath, [path.resolve("scripts/mock-n8n.mjs")], {
    env: { ...process.env, N8N_WEBHOOK_SECRET: SECRET, MOCK_N8N_PORT: String(PORT) },
    stdio: "pipe",
  });
  await new Promise<void>((resolve, reject) => {
    mock.stdout!.on("data", (d) => String(d).includes("listening") && resolve());
    mock.on("error", reject);
    setTimeout(() => reject(new Error("mock n8n did not start")), 8000);
  });
});
afterAll(() => {
  mock?.kill();
});
beforeEach(async () => {
  await control("/__reset", {});
});

/** A fresh database with one new concierge lead; returns its lead.captured job. */
function freshJob() {
  const repo = tempRepo();
  const r = captureLead(repo, captureInput());
  const job = repo.jobsFor({ leadId: r.lead.id }).find((j) => j.eventType === "lead.captured")!;
  return { repo, lead: r.lead, job };
}

describe("webhook signing and configuration", () => {
  it("verifies valid signatures and rejects stale, missing or tampered ones", () => {
    const now = Math.floor(Date.now() / 1000);
    const n = "a".repeat(32);
    const h = (ts: number, nonce = n) => ({ timestamp: String(ts), nonce, signature: signPayload(SECRET, ts, nonce, "{}") });
    expect(verifySignature(SECRET, h(now), "{}", now)).toEqual({ ok: true });
    expect(verifySignature(SECRET, h(now - 1000), "{}", now)).toEqual({ ok: false, reason: "stale" });
    expect(verifySignature(SECRET, h(now), '{"x":1}', now)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifySignature(SECRET, { ...h(now), nonce: "b".repeat(32) }, "{}", now)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifySignature(SECRET, { ...h(now), timestamp: null }, "{}", now)).toEqual({ ok: false, reason: "missing" });
    expect(verifySignature("other", h(now), "{}", now)).toEqual({ ok: false, reason: "mismatch" });
  });

  it("only allows https, or plain http to a loopback host, with no credentials, query or fragment", () => {
    expect(validateWebhookUrl("https://n8n.example.com/webhook")?.host).toBe("n8n.example.com");
    expect(validateWebhookUrl("http://localhost:5678/webhook")).not.toBeNull();
    expect(validateWebhookUrl("http://127.0.0.1:5678/webhook")).not.toBeNull();
    for (const bad of ["http://evil.example.com/x", "http://10.0.0.5:5678/x", "http://localhost.evil.com/x", "https://user:pw@n8n.example.com/x", "https://n8n.example.com/x?y=1", "javascript:alert(1)", undefined]) {
      expect(validateWebhookUrl(bad)).toBeNull();
    }
  });

  it("routes each event to its own workflow path and defaults to simulate mode", () => {
    expect(webhookUrl(cfg(), "lead.captured")?.toString()).toBe(`${BASE}/aurel-lead-capture`);
    expect(webhookUrl(cfg({ baseUrl: BASE + "/" }), "viewing.cancelled")?.toString()).toBe(`${BASE}/aurel-viewing-notifications`);
    expect(webhookUrl(cfg(), "email.send")?.pathname).toBe("/webhook/aurel-email-delivery");
    expect(readAutomationConfig({} as NodeJS.ProcessEnv).mode).toBe("simulate");
  });
});

describe("dispatch to n8n (mock workflows)", () => {
  it("simulate mode makes no network call", async () => {
    const { repo, job } = freshJob();
    const out = await processJob(repo, job.id, cfg({ mode: "simulate" }), (() => {
      throw new Error("network must not be used");
    }) as never);
    expect(out).toMatchObject({ state: "simulated", attempts: 1 });
  });

  it("delivers a signed event and records n8n's structured result", async () => {
    const { repo, job } = freshJob();
    const out = await processJob(repo, job.id, cfg());
    expect(out).toMatchObject({ state: "delivered", result: "logged", attempts: 1 });
    expect(repo.listRuns(10, job.id)[0]).toMatchObject({ outcome: "delivered", httpStatus: 200 });
    const [r] = await received();
    expect(r.path).toBe("aurel-lead-capture");
  });

  it("each event type reaches its workflow; a full journey needs no manual step", async () => {
    const repo = tempRepo();
    const v = submitViewing(repo, validInput({ timeline: "asap", budgetUsd: 1_500_000 }));
    await dispatchQueued(repo, v.queued, { automation: cfg(), email: mockEmail() });
    const paths = (await received()).map((r) => `${r.path}:${r.payload.eventType}`).sort();
    expect(paths).toEqual([
      "aurel-admin-notifications:admin.alert",
      "aurel-lead-capture:lead.captured",
      "aurel-lead-qualification:lead.qualified",
      "aurel-viewing-notifications:viewing.requested",
    ]);
    expect(repo.listJobs().every((j) => j.state === "delivered")).toBe(true);
  });

  it("an already-processed job is not dispatched again (claim guard)", async () => {
    const { repo, job } = freshJob();
    await processJob(repo, job.id, cfg());
    expect(await processJob(repo, job.id, cfg())).toBeNull();
  });

  it("a manual retry of a processed event is reported as duplicate", async () => {
    const { repo, job } = freshJob();
    await processJob(repo, job.id, cfg());
    repo.recordJobAttempt(job.id, "unknown", null, "pretend we lost the reply");
    expect((await processJob(repo, job.id, cfg(), fetch, { retryable: ["unknown"] }))?.state).toBe("duplicate");
  });

  it("failure: bounded retries, then failed; the lead is kept; retry-all recovers", async () => {
    await setMode("fail");
    const { repo, lead, job } = freshJob();
    expect(await processJob(repo, job.id, cfg())).toMatchObject({ state: "failed", attempts: 3, error: "n8n returned HTTP 500" });
    expect(repo.getLead(lead.id)).toMatchObject({ name: "Capture Demo", status: "new" });
    expect(repo.listRuns(10, job.id).map((r) => r.outcome)).toEqual(["failed", "retrying", "retrying"]);
    await setMode("ok");
    const r = await retryAllFailed(repo, { automation: cfg(), email: mockEmail() });
    expect(r.attempted).toBe(1);
    expect(repo.getJob(job.id)).toMatchObject({ state: "delivered", attempts: 4 });
  });

  it("transient failure recovers within the retry budget", async () => {
    await setMode("flaky");
    const { repo, job } = freshJob();
    expect(await processJob(repo, job.id, cfg())).toMatchObject({ state: "delivered", attempts: 3 });
  });

  it("timeout is recorded as unknown, never as success, and is not retried automatically", async () => {
    await setMode("timeout");
    const { repo, job } = freshJob();
    expect(await processJob(repo, job.id, cfg({ timeoutMs: 400 }))).toMatchObject({ state: "unknown", attempts: 1 });
  });

  it("4xx fails without retry; a wrong secret is rejected by the receiver", async () => {
    await setMode("reject");
    const a = freshJob();
    expect(await processJob(a.repo, a.job.id, cfg())).toMatchObject({ state: "failed", attempts: 1 });
    await setMode("ok");
    const b = freshJob();
    expect(await processJob(b.repo, b.job.id, cfg({ secret: "wrong-secret" }))).toMatchObject({ state: "failed", error: "n8n rejected the request (HTTP 401)" });
  });

  it("misconfiguration fails safely with a clear, secret-free message", async () => {
    const { repo, job } = freshJob();
    const out = await processJob(repo, job.id, cfg({ baseUrl: "http://evil.example.com/hook" }));
    expect(out).toMatchObject({ state: "failed" });
    expect(out?.error).toMatch(/not allowed/);
    expect(out?.error).not.toContain(SECRET);
  });

  it("n8n down: emails still go out and the lead is stored", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    await dispatchQueued(repo, r.queued, { automation: cfg({ baseUrl: "http://127.0.0.1:9/webhook", backoffMs: [1, 1] }), email: mockEmail() });
    expect(repo.listJobs().every((j) => j.state === "failed")).toBe(true);
    expect(repo.listEmails()[0].state).toBe("mocked");
    expect(repo.getLead(r.lead.id)).not.toBeNull();
  });

  it("interrupted work is recovered as unknown", () => {
    const { repo, job } = freshJob();
    repo.claimJob(job.id, ["pending"], new Date(Date.now() - 10 * 60_000).toISOString());
    expect(repo.recoverStaleProcessing(60_000)).toBe(1);
    expect(repo.getJob(job.id)?.state).toBe("unknown");
  });
});

describe("email through the n8n email-delivery workflow", () => {
  it("is previewed by n8n and redirected to the test inbox by the demo guard", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    const id = r.queued.emailIds[0];
    const out = await deliverEmail(repo, id, { automation: cfg(), email: mockEmail({ transport: "n8n", testRecipient: "inbox@example.com" }) });
    expect(out?.state).toBe("previewed");
    const [req] = (await received()).filter((x) => x.path === "aurel-email-delivery");
    expect((req.payload.email as { to: string }).to).toBe("inbox@example.com");
  });
});

describe("inbound calls from n8n (follow-up schedule)", () => {
  const CALLBACK = "callback-secret-for-tests-only-0123";
  const signed = (body: string, nonce = newNonce(), ts = Math.floor(Date.now() / 1000), secret = CALLBACK) =>
    new Request("http://localhost/api/automation/follow-ups", {
      method: "POST",
      body,
      headers: { "x-aurel-timestamp": String(ts), "x-aurel-nonce": nonce, "x-aurel-signature": signPayload(secret, ts, nonce, body) },
    });

  it("needs its own secret, a valid signature and a fresh nonce", async () => {
    const repo = tempRepo();
    const prev = process.env.N8N_CALLBACK_SECRET;
    try {
      delete process.env.N8N_CALLBACK_SECRET;
      expect(await verifyInbound(signed("{}"), repo)).toMatchObject({ ok: false, status: 503 });
      process.env.N8N_CALLBACK_SECRET = CALLBACK;
      const nonce = newNonce();
      expect(await verifyInbound(signed("{}", nonce), repo)).toMatchObject({ ok: true });
      expect(await verifyInbound(signed("{}", nonce), repo)).toMatchObject({ ok: false, status: 401, error: "Signature rejected (replayed)" });
      expect(await verifyInbound(signed("{}", newNonce(), undefined, "wrong-secret-wrong-secret-0000"), repo)).toMatchObject({ ok: false, status: 401 });
      expect(await verifyInbound(signed("{}", newNonce(), Math.floor(Date.now() / 1000) - 3600), repo)).toMatchObject({ ok: false, status: 401 });
      expect(await verifyInbound(signed("x".repeat(5000)), repo)).toMatchObject({ ok: false, status: 413 });
    } finally {
      if (prev === undefined) delete process.env.N8N_CALLBACK_SECRET;
      else process.env.N8N_CALLBACK_SECRET = prev;
    }
  });
});
