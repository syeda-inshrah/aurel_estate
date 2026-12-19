import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SMTPServer } from "smtp-server";
import type { AddressInfo } from "node:net";
import { deliverEmail, resolveRecipient, type SmtpSender } from "@/lib/email/deliver";
import { captureLead, unsubscribe } from "@/lib/leads/service";
import { captureInput, mockEmail, tempRepo } from "./helpers";

interface Received { from: string; to: string[]; raw: string }
const inbox: Received[] = [];
let server: SMTPServer;
let port = 0;

beforeAll(async () => {
  // A local SMTP sink: accepts mail on 127.0.0.1 and keeps it in memory. Nothing leaves the machine.
  server = new SMTPServer({
    authOptional: true,
    disabledCommands: ["STARTTLS"],
    logger: false,
    onData(stream, session, cb) {
      let raw = "";
      stream.on("data", (c) => (raw += c));
      stream.on("end", () => {
        inbox.push({ from: session.envelope.mailFrom ? session.envelope.mailFrom.address : "", to: session.envelope.rcptTo.map((r) => r.address), raw });
        cb();
      });
    },
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const smtpCfg = (over = {}) => mockEmail({ transport: "smtp", testRecipient: "owner-test@example.com", smtp: { host: "127.0.0.1", port, secure: false }, ...over });

describe("email delivery", () => {
  it("demo guard: redirects to the test inbox, blocks without one, passes through only when turned off", () => {
    expect(resolveRecipient(mockEmail({ testRecipient: "t@example.com" }), "buyer@example.com")).toEqual({ to: "t@example.com" });
    expect(resolveRecipient(mockEmail({ testRecipient: null }), "buyer@example.com")).toHaveProperty("blocked");
    expect(resolveRecipient(mockEmail({ demoMode: false }), "buyer@example.com")).toEqual({ to: "buyer@example.com" });
  });

  it("mock transport stores the message and never touches the network", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    expect(await deliverEmail(repo, r.queued.emailIds[0], { email: mockEmail(), smtpFactory: () => Promise.reject(new Error("no smtp")) })).toEqual({ state: "mocked" });
    expect(repo.getEmail(r.queued.emailIds[0])).toMatchObject({ transport: "mock", providerMessageId: expect.stringMatching(/^mock-/) });
  });

  it("SMTP: really delivers to a local SMTP server, redirected to the test inbox, with List-Unsubscribe on marketing", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput({ marketingConsent: true }));
    for (const id of r.queued.emailIds) expect((await deliverEmail(repo, id, { email: smtpCfg() }))?.state).toBe("sent");
    expect(inbox).toHaveLength(2);
    expect(inbox.every((m) => m.to.join() === "owner-test@example.com")).toBe(true);
    expect(inbox.some((m) => m.raw.includes("capture.demo@example.com"))).toBe(false);
    const marketing = inbox.find((m) => /recommend/i.test(m.raw))!;
    expect(marketing.raw.replace(/\r\n\s+/g, " ")).toMatch(/List-Unsubscribe: <http\S*\/api\/unsubscribe\?token=/);
    expect(inbox.find((m) => m !== marketing)!.raw).not.toMatch(/List-Unsubscribe/);
  });

  it("SMTP blocked by the guard when no test inbox is set; nothing is sent", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    const before = inbox.length;
    expect((await deliverEmail(repo, r.queued.emailIds[0], { email: smtpCfg({ testRecipient: null }) }))?.state).toBe("blocked");
    expect(inbox.length).toBe(before);
  });

  it("SMTP errors are recorded generically (timeout = unknown); provider text is never stored", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    const failing = (code: string) => () =>
      Promise.resolve<SmtpSender>({ sendMail: () => Promise.reject(Object.assign(new Error("535 auth failed for user secret@example.com pass hunter2"), { code })) });
    const id = r.queued.emailIds[0];
    expect(await deliverEmail(repo, id, { email: smtpCfg(), smtpFactory: failing("EAUTH") })).toMatchObject({ state: "failed", error: "SMTP delivery failed (EAUTH)" });
    expect(await deliverEmail(repo, id, { email: smtpCfg(), smtpFactory: failing("ETIMEDOUT") }, { retryable: ["failed"] })).toMatchObject({ state: "unknown" });
    expect(JSON.stringify(repo.listRuns(10, id))).not.toContain("hunter2");
  });

  it("marketing consent is re-checked at send time", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput({ marketingConsent: true }));
    const rec = repo.emailsFor({ leadId: r.lead.id }).find((e) => e.template === "recommendations")!;
    repo.updateLead(r.lead.id, { marketingConsent: false });
    expect(await deliverEmail(repo, rec.id, { email: smtpCfg() })).toMatchObject({ state: "skipped" });
    unsubscribe(repo, r.lead.unsubscribeToken);
  });
});

describe("demo guard, defence in depth", () => {
  it("never addresses anyone but the test inbox: one envelope recipient, header injection refused", async () => {
    const repo = tempRepo();
    const r = captureLead(repo, captureInput());
    const sent: unknown[] = [];
    const spy = () => Promise.resolve<SmtpSender>({ sendMail: async (m) => (sent.push(m), { messageId: "x" }) });
    expect(await deliverEmail(repo, r.queued.emailIds[0], { email: smtpCfg(), smtpFactory: spy })).toMatchObject({ state: "sent" });
    expect(sent[0]).toMatchObject({ to: "owner-test@example.com", envelope: { to: ["owner-test@example.com"] } });

    // A malformed test inbox setting (several addresses) is refused rather than sent.
    const r2 = captureLead(repo, captureInput({ email: "second@example.com" }));
    const bad = smtpCfg({ testRecipient: "owner-test@example.com, other@example.com" });
    expect(await deliverEmail(repo, r2.queued.emailIds[0], { email: bad, smtpFactory: spy })).toMatchObject({ state: "blocked" });
    expect(sent).toHaveLength(1);
  });
});
