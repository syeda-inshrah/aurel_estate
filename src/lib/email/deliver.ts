import { readAutomationConfig, signedPost, webhookUrl, type AutomationConfig } from "@/lib/automation/dispatch";
import { appUrl, readEmailConfig, type EmailConfig } from "@/lib/config";
import type { EmailMessage, EmailState } from "@/lib/domain/lead";
import type { Repository } from "@/lib/db/sqlite";

/** Minimal surface of a nodemailer transporter, so tests can inject a fake. */
export interface SmtpSender {
  sendMail(msg: {
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
    headers?: Record<string, string>;
    envelope?: { from: string; to: string[] };
  }): Promise<{ messageId?: string }>;
}

export interface DeliverDeps {
  email?: EmailConfig;
  automation?: AutomationConfig;
  fetchImpl?: typeof fetch;
  smtpFactory?: (cfg: EmailConfig["smtp"]) => Promise<SmtpSender>;
}

async function defaultSmtpFactory(cfg: EmailConfig["smtp"]): Promise<SmtpSender> {
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

/**
 * Demo safety guard. With DEMO_MODE on (the default), real delivery (SMTP or
 * n8n) only ever goes to DEMO_TEST_RECIPIENT: every message is redirected
 * there, or blocked if no test inbox is configured. The mock transport never
 * leaves the machine, so it is not redirected.
 */
export function resolveRecipient(cfg: EmailConfig, original: string): { to: string } | { blocked: string } {
  if (!cfg.demoMode) return { to: original };
  if (!cfg.testRecipient) return { blocked: "DEMO_MODE is on and DEMO_TEST_RECIPIENT is not set, so nothing was sent" };
  return { to: cfg.testRecipient };
}

function listUnsubscribe(email: EmailMessage, repo: Repository): Record<string, string> {
  if (email.category !== "marketing" || !email.leadId) return {};
  const lead = repo.getLead(email.leadId);
  if (!lead) return {};
  const url = `${appUrl()}/api/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`;
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

const isSingleAddress = (v: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(v);
const bareAddress = (from: string) => from.match(/<([^>]+)>/)?.[1] ?? from;

/**
 * Deliver one queued email. Claimed atomically, so it cannot be sent twice in
 * parallel; a timeout is recorded as "unknown", never as sent.
 */
export async function deliverEmail(repo: Repository, emailId: string, deps: DeliverDeps = {}, opts: { retryable?: EmailState[] } = {}) {
  const cfg = deps.email ?? readEmailConfig();
  const email = repo.claimEmail(emailId, opts.retryable ?? ["pending"]);
  if (!email) return null;
  const started = Date.now();
  const finish = (state: EmailState, d: { transport?: EmailMessage["transport"]; providerMessageId?: string | null; error?: string | null; http?: number | null } = {}) => {
    repo.recordEmailAttempt(emailId, state, d);
    repo.logRun({ kind: "email", refId: emailId, label: `email:${email.template}`, outcome: state, httpStatus: d.http ?? null, durationMs: Date.now() - started, detail: d.error ?? d.transport ?? null });
    return { state, error: d.error ?? undefined };
  };

  // Consent is re-checked at send time: an unsubscribe after queuing still wins.
  if (email.category === "marketing" && email.leadId) {
    const lead = repo.getLead(email.leadId);
    if (!lead || !lead.marketingConsent || lead.unsubscribedAt) return finish("skipped", { error: "No marketing consent, or the buyer unsubscribed" });
  }

  if (cfg.transport === "mock") {
    // Local mock outbox: the rendered message stays in the database and is
    // viewable in the admin dashboard. Nothing leaves the machine.
    return finish("mocked", { transport: "mock", providerMessageId: `mock-${email.id.slice(0, 8)}` });
  }

  const recipient = resolveRecipient(cfg, email.toAddress);
  if ("blocked" in recipient) return finish("blocked", { transport: cfg.transport, error: recipient.blocked });
  // Second, independent check right before anything leaves the machine: in demo mode the
  // only deliverable address is the configured test inbox, whatever happened above.
  if (cfg.demoMode && (!isSingleAddress(recipient.to) || recipient.to.toLowerCase() !== cfg.testRecipient)) {
    return finish("blocked", { transport: cfg.transport, error: "Demo guard: recipient is not the configured test inbox" });
  }

  if (cfg.transport === "smtp") {
    if (!cfg.smtp.host) return finish("failed", { transport: "smtp", error: "SMTP_HOST is not configured" });
    // A username without a password means the setup is unfinished: don't contact the provider at all.
    if (cfg.smtp.user && !cfg.smtp.pass) return finish("failed", { transport: "smtp", error: "SMTP_PASS is not configured" });
    try {
      const sender = await (deps.smtpFactory ?? defaultSmtpFactory)(cfg.smtp);
      const info = await sender.sendMail({
        from: cfg.from,
        to: recipient.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
        headers: listUnsubscribe(email, repo),
        // Explicit SMTP envelope: the server is told about exactly one recipient, so no header can add another.
        envelope: { from: bareAddress(cfg.from), to: [recipient.to] },
      });
      return finish("sent", { transport: "smtp", providerMessageId: info.messageId ?? null });
    } catch (e) {
      // Provider errors can echo addresses or credentials: record only a generic reason.
      // A timeout may happen after the server accepted the message, so it is "unknown", not "failed".
      const code = (e as { code?: string }).code;
      return finish(code === "ETIMEDOUT" ? "unknown" : "failed", { transport: "smtp", error: `SMTP delivery failed${code ? ` (${code.slice(0, 20)})` : ""}` });
    }
  }

  // n8n transport: the "email delivery" workflow sends (or previews) the message.
  const auto = deps.automation ?? readAutomationConfig();
  const url = webhookUrl(auto, "email.send");
  if (!url || !auto.secret) return finish("failed", { transport: "n8n", error: "EMAIL_TRANSPORT=n8n needs N8N_WEBHOOK_BASE_URL and N8N_WEBHOOK_SECRET" });
  const body = JSON.stringify({
    eventId: email.id,
    eventType: "email.send",
    idempotencyKey: email.idempotencyKey,
    demo: true,
    email: { id: email.id, template: email.template, category: email.category, to: recipient.to, subject: email.subject, html: email.html, text: email.text, headers: listUnsubscribe(email, repo) },
  });
  const r = await signedPost(url, auto.secret, body, { "idempotency-key": email.idempotencyKey }, auto.timeoutMs, deps.fetchImpl ?? fetch);
  if (r.error === "timeout") return finish("unknown", { transport: "n8n", error: `No response within ${auto.timeoutMs} ms; delivery not verified` });
  if (r.error === "network") return finish("failed", { transport: "n8n", error: "Could not reach n8n (is it running?)" });
  const b = (r.json ?? {}) as { ok?: unknown; result?: unknown; duplicate?: unknown };
  if (r.status! < 300 && b.ok === true && b.duplicate === true) return finish("sent", { transport: "n8n", http: r.status, error: "n8n reported this message was already handled" });
  if (r.status! < 300 && b.ok === true && (b.result === "sent" || b.result === "previewed")) return finish(b.result, { transport: "n8n", http: r.status });
  return finish("failed", { transport: "n8n", http: r.status, error: r.status! < 300 ? "n8n replied without a recognised result" : `n8n returned HTTP ${r.status}` });
}
