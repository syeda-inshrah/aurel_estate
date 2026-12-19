import "server-only";
import { readEmailConfig } from "@/lib/config";
import { readAutomationConfig, validateWebhookUrl } from "./dispatch";

export interface ModeLine {
  area: string;
  status: "live" | "simulated" | "misconfigured";
  title: string;
  detail: string;
}

/** Human description of what is real and what is simulated right now. Never includes secrets. */
export function describeAutomation(): ModeLine[] {
  const a = readAutomationConfig();
  const e = readEmailConfig();
  const lines: ModeLine[] = [];

  if (a.mode === "simulate") {
    lines.push({ area: "n8n", status: "simulated", title: "n8n workflows: simulated", detail: "Events are logged here as Simulated. Nothing is sent to n8n. Set AUTOMATION_MODE=webhook to connect a running n8n." });
  } else {
    const url = validateWebhookUrl(a.baseUrl);
    lines.push(
      url && a.secret
        ? { area: "n8n", status: "live", title: "n8n workflows: connected", detail: `Signed events go to ${url.host}. States below are what n8n reported back.` }
        : { area: "n8n", status: "misconfigured", title: "n8n workflows: not configured", detail: "AUTOMATION_MODE is webhook but N8N_WEBHOOK_BASE_URL or N8N_WEBHOOK_SECRET is missing or invalid. Leads are stored; events will fail until it is fixed." },
    );
  }

  if (e.transport === "mock") {
    lines.push({ area: "email", status: "simulated", title: "Email: local mock outbox", detail: "Emails are rendered and stored here for preview. Nothing is delivered to any inbox." });
  } else if (e.transport === "smtp") {
    const guard = e.demoMode ? (e.testRecipient ? "Demo guard on: every message is redirected to the configured test inbox." : "Demo guard on with no test inbox set: messages are blocked.") : "Demo guard OFF: messages go to real recipients.";
    lines.push(e.smtp.host
      ? { area: "email", status: "live", title: `Email: SMTP (${e.smtp.host})`, detail: guard }
      : { area: "email", status: "misconfigured", title: "Email: SMTP not configured", detail: "EMAIL_TRANSPORT is smtp but SMTP_HOST is missing. Emails will fail until it is set." });
  } else {
    lines.push({ area: "email", status: "live", title: "Email: sent through n8n", detail: `The n8n email-delivery workflow sends or previews each message. ${e.demoMode ? "Demo guard on: only the test inbox can receive mail." : "Demo guard OFF."}` });
  }
  return lines;
}
