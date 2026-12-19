/**
 * Server configuration read from environment variables. Values are validated
 * and defaulted here; secrets never leave the server and are never logged.
 */
export type EmailTransportName = "mock" | "smtp" | "n8n";

export function appUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.APP_URL || "http://localhost:3000";
  try {
    const u = new URL(raw);
    return u.origin;
  } catch {
    return "http://localhost:3000";
  }
}

export interface EmailConfig {
  transport: EmailTransportName;
  from: string;
  adminNotifyTo: string;
  /** DEMO_MODE=true: SMTP/n8n mail may only go to DEMO_TEST_RECIPIENT; everything else is redirected there or blocked. */
  demoMode: boolean;
  testRecipient: string | null;
  smtp: { host?: string; port: number; secure: boolean; user?: string; pass?: string };
}

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function readEmailConfig(env: NodeJS.ProcessEnv = process.env): EmailConfig {
  const t = env.EMAIL_TRANSPORT;
  const transport: EmailTransportName = t === "smtp" || t === "n8n" ? t : "mock";
  const port = Number(env.SMTP_PORT) || 587;
  return {
    transport,
    from: env.EMAIL_FROM && EMAIL_RE.test(env.EMAIL_FROM.replace(/^.*<|>$/g, "")) ? env.EMAIL_FROM : "Aurel Estates (demo) <concierge@aurel-estates.example>",
    adminNotifyTo: env.ADMIN_NOTIFY_EMAIL && EMAIL_RE.test(env.ADMIN_NOTIFY_EMAIL) ? env.ADMIN_NOTIFY_EMAIL : "desk@aurel-estates.example",
    demoMode: env.DEMO_MODE !== "false",
    testRecipient: env.DEMO_TEST_RECIPIENT && EMAIL_RE.test(env.DEMO_TEST_RECIPIENT) ? env.DEMO_TEST_RECIPIENT.toLowerCase() : null,
    smtp: {
      host: env.SMTP_HOST || undefined,
      port,
      secure: env.SMTP_SECURE ? env.SMTP_SECURE === "true" : port === 465,
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASS || undefined,
    },
  };
}

/** Days after capture before the single follow-up reminder (only with marketing consent). */
export function followUpDelayDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.FOLLOW_UP_DELAY_DAYS);
  return Number.isFinite(n) && n >= 0 && n <= 60 ? n : 3;
}
