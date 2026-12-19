import { describe, expect, it } from "vitest";
import { buildJobPayload } from "@/lib/automation/dispatch";
import { dispatchQueued } from "@/lib/automation/run";
import { captureLead, decideViewing, queueDueFollowUps, submitViewing, unsubscribe } from "@/lib/leads/service";
import { captureInput, mockEmail, noNetwork, simulate, tempRepo, validInput } from "./helpers";

const deps = { email: mockEmail(), automation: simulate(), fetchImpl: noNetwork };

describe("concierge lead capture", () => {
  it("creates a qualified lead with a welcome email and a lead.captured event; no marketing without opt-in", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    expect(r).toMatchObject({ created: true, duplicate: false });
    expect(r.lead).toMatchObject({ source: "concierge", tier: "warm", score: 45, marketingConsent: false, timeline: "1-3m" });
    expect(r.lead.reference).toMatch(/^AEL-[2-9A-Z]{6}$/);
    await dispatchQueued(repo, r.queued, deps);
    expect(repo.emailsFor({ leadId: r.lead.id }).map((e) => [e.template, e.state])).toEqual([["welcome", "mocked"]]);
    expect(repo.jobsFor({ leadId: r.lead.id }).map((j) => [j.eventType, j.state]).sort()).toEqual([["lead.captured", "simulated"], ["lead.qualified", "simulated"]]);
  });

  it("queues personalized recommendations only with explicit opt-in", () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput({ marketingConsent: true }));
    const templates = repo.emailsFor({ leadId: r.lead.id }).map((e) => [e.template, e.category]);
    expect(templates).toEqual([["welcome", "transactional"], ["recommendations", "marketing"]]);
  });

  it("a replayed submission returns the same lead without new work", () => {
    const repo = tempRepo();
    const input = captureInput();
    const a = captureLead(repo, input);
    const b = captureLead(repo, { ...input, name: "Changed" });
    expect(b).toMatchObject({ duplicate: true, created: false });
    expect(b.lead.id).toBe(a.lead.id);
    expect(b.queued).toEqual({ emailIds: [], jobIds: [] });
    expect(repo.listEmails()).toHaveLength(1);
  });

  it("a returning buyer is merged by email; a later submission without opt-in never revokes consent", () => {
    const repo = tempRepo();
    const a = captureLead(repo, captureInput({ marketingConsent: true, lifestyle: ["pool"] }));
    const b = captureLead(repo, captureInput({ email: "CAPTURE.demo@example.com", lifestyle: ["views"], timeline: "asap" }));
    expect(b).toMatchObject({ created: false, duplicate: false });
    expect(b.lead.id).toBe(a.lead.id);
    expect(b.lead.lifestyle.sort()).toEqual(["pool", "views"]);
    expect(b.lead.marketingConsent).toBe(true);
    expect(repo.stats().leads.total).toBe(1);
    expect(repo.listEmails({ template: "welcome" })).toHaveLength(1);
  });
});

describe("viewing requests", () => {
  it("are stored as pending, never confirmed, with acknowledgement and admin emails", async () => {
    const repo = tempRepo();
    const r = submitViewing(repo, validInput());
    expect(r.duplicate).toBe(false);
    expect(r.viewing.status).toBe("pending");
    await dispatchQueued(repo, r.queued, deps);
    const emails = repo.emailsFor({ viewingId: r.viewing.id });
    expect(emails.map((e) => e.template).sort()).toEqual(["admin-viewing-request", "viewing-ack"]);
    const ack = emails.find((e) => e.template === "viewing-ack")!;
    expect(ack.subject).toMatch(/pending confirmation/);
    expect(ack.text).toMatch(/not yet a confirmed appointment/);
    expect(ack.text).not.toMatch(/is confirmed/);
    expect(emails.find((e) => e.template === "admin-viewing-request")!.toAddress).toBe("desk@aurel-estates.example");
    expect(repo.jobsFor({ viewingId: r.viewing.id }).map((j) => j.eventType)).toEqual(["viewing.requested"]);
  });

  it("prevent duplicates: same submission, and a second open request for the same home", () => {
    const repo = tempRepo();
    const input = validInput();
    const a = submitViewing(repo, input);
    expect(submitViewing(repo, input)).toMatchObject({ duplicate: "submission", viewing: { id: a.viewing.id } });
    expect(submitViewing(repo, validInput({ email: "TEST.person@example.com" }))).toMatchObject({ duplicate: "open-request", viewing: { id: a.viewing.id } });
    expect(submitViewing(repo, validInput({ propertyId: "AE-006" })).duplicate).toBe(false);
    decideViewing(repo, a.viewing.id, "cancel", null);
    expect(submitViewing(repo, validInput()).duplicate).toBe(false); // cancelled no longer blocks
    expect(repo.stats().leads.total).toBe(1);
  });

  it("requalify the buyer and alert the desk when a lead becomes Hot", () => {
    const repo = tempRepo();
    const r = submitViewing(repo, validInput({ timeline: "asap", budgetUsd: 1_500_000, phone: "+1 512 555 0100" }));
    const lead = repo.getLead(r.viewing.leadId!)!;
    expect(lead).toMatchObject({ tier: "hot", score: 85 });
    expect(lead.scoreReasons.map((x) => x.label)).toContain("Requested a viewing");
    expect(repo.jobsFor({ leadId: lead.id }).map((j) => j.eventType)).toContain("admin.alert");
  });

  it("admin decisions: confirm → confirmation email; invalid transitions are refused", async () => {
    const repo = tempRepo();
    const { viewing } = submitViewing(repo, validInput());
    const c = decideViewing(repo, viewing.id, "confirm", "Meet at the lobby");
    if (!("queued" in c)) throw new Error("expected success");
    expect(c.viewing).toMatchObject({ status: "confirmed", statusNote: "Meet at the lobby" });
    await dispatchQueued(repo, c.queued, deps);
    const conf = repo.emailsFor({ viewingId: viewing.id }).find((e) => e.template === "viewing-confirmed")!;
    expect(conf).toMatchObject({ state: "mocked" });
    expect(conf.html).toContain("Meet at the lobby");
    expect(decideViewing(repo, viewing.id, "confirm", null)).toMatchObject({ status: 409 });
    expect("queued" in decideViewing(repo, viewing.id, "cancel", null)).toBe(true);
    expect(decideViewing(repo, viewing.id, "cancel", null)).toMatchObject({ status: 409 });
    expect(decideViewing(repo, "00000000-0000-4000-8000-000000000000", "confirm", null)).toMatchObject({ status: 404 });
    expect(repo.emailsFor({ viewingId: viewing.id }).filter((e) => e.template === "viewing-cancelled")).toHaveLength(1);
  });
});

describe("consent: unsubscribe and follow-ups", () => {
  it("unsubscribe withdraws consent and skips unsent marketing email; it is idempotent", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput({ marketingConsent: true }));
    expect(unsubscribe(repo, "short")).toEqual({ ok: false });
    expect(unsubscribe(repo, "x".repeat(32))).toEqual({ ok: false });
    expect(unsubscribe(repo, r.lead.unsubscribeToken)).toEqual({ ok: true });
    expect(unsubscribe(repo, r.lead.unsubscribeToken)).toEqual({ ok: true, alreadyUnsubscribed: true });
    expect(repo.getLead(r.lead.id)).toMatchObject({ marketingConsent: false });
    await dispatchQueued(repo, r.queued, deps);
    const states = Object.fromEntries(repo.emailsFor({ leadId: r.lead.id }).map((e) => [e.template, e.state]));
    expect(states).toEqual({ welcome: "mocked", recommendations: "skipped" });
  });

  it("one follow-up per consenting lead, after the delay, never with a viewing or after unsubscribing", () => {
    const repo = tempRepo();
    const old = new Date(Date.now() - 5 * 86_400_000);
    const due = captureLead(repo, captureInput({ marketingConsent: true, email: "due@example.com" }), old);
    captureLead(repo, captureInput({ marketingConsent: false, email: "noconsent@example.com" }), old);
    const gone = captureLead(repo, captureInput({ marketingConsent: true, email: "gone@example.com" }), old);
    unsubscribe(repo, gone.lead.unsubscribeToken);
    captureLead(repo, captureInput({ marketingConsent: true, email: "viewing@example.com" }), old);
    submitViewing(repo, validInput({ email: "viewing@example.com" }));
    captureLead(repo, captureInput({ marketingConsent: true, email: "recent@example.com" }));

    const first = queueDueFollowUps(repo);
    expect(first.leadIds).toEqual([due.lead.id]);
    expect(queueDueFollowUps(repo).leadIds).toEqual([]);
    const fu = repo.listEmails({ template: "follow-up" });
    expect(fu).toHaveLength(1);
    expect(fu[0]).toMatchObject({ category: "marketing", toAddress: "due@example.com" });
    expect(fu[0].html).toContain("/unsubscribe?token=");
  });
});

describe("privacy", () => {
  it("webhook payloads carry the minimum: no phone or notes, and contact details only on lead capture", () => {
    const repo = tempRepo();
    const r = submitViewing(repo, validInput({ phone: "+1 512 555 0199", notes: "secret note", preferences: "private pref" }));
    for (const job of repo.listJobs()) {
      const p = JSON.stringify(buildJobPayload(repo, job));
      expect(p).not.toContain("555 0199");
      expect(p).not.toContain("secret note");
      expect(p).not.toContain("private pref");
      if (job.eventType !== "lead.captured") {
        expect(p).not.toContain("test.person@example.com");
        expect(p).not.toContain("Test Person");
      }
    }
    expect(JSON.stringify(buildJobPayload(repo, repo.jobsFor({ viewingId: r.viewing.id })[0]))).toContain('"status":"pending"');
  });

  it("emails escape user-supplied text", () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput({ name: '<img src=x onerror="alert(1)">' }));
    const html = repo.emailsFor({ leadId: r.lead.id })[0].html;
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
  });
});
