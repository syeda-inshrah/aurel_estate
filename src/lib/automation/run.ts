import type { Repository } from "@/lib/db/sqlite";
import type { Queued } from "@/lib/leads/service";
import { deliverEmail, type DeliverDeps } from "@/lib/email/deliver";
import { processJob, readAutomationConfig } from "./dispatch";

/**
 * Dispatch work queued by a committed transaction. Emails and webhooks run
 * independently: n8n being down never stops an email, and vice versa. Errors
 * are contained; the stored lead or viewing is never affected.
 */
export async function dispatchQueued(repo: Repository, queued: Queued, deps: DeliverDeps = {}) {
  const automation = deps.automation ?? readAutomationConfig();
  const fetchImpl = deps.fetchImpl ?? fetch;
  await Promise.all([
    (async () => {
      for (const id of queued.emailIds) {
        try {
          await deliverEmail(repo, id, deps);
        } catch (e) {
          console.error("[email] delivery error:", (e as Error).name); // no PII in logs
        }
      }
    })(),
    (async () => {
      for (const id of queued.jobIds) {
        try {
          await processJob(repo, id, automation, fetchImpl);
        } catch (e) {
          console.error("[automation] dispatch error:", (e as Error).name);
        }
      }
    })(),
  ]);
}

/** Retry everything that failed or timed out (manual action from the dashboard). */
export async function retryAllFailed(repo: Repository, deps: DeliverDeps = {}) {
  const jobs = [...repo.listJobs({ state: "failed", limit: 100 }), ...repo.listJobs({ state: "unknown", limit: 100 })];
  const emails = [...repo.listEmails({ state: "failed", limit: 100 }), ...repo.listEmails({ state: "unknown", limit: 100 })];
  const automation = deps.automation ?? readAutomationConfig();
  let done = 0;
  for (const j of jobs) if (await processJob(repo, j.id, automation, deps.fetchImpl ?? fetch, { retryable: ["failed", "unknown"] })) done++;
  for (const e of emails) if (await deliverEmail(repo, e.id, deps, { retryable: ["failed", "unknown"] })) done++;
  return { attempted: jobs.length + emails.length, processed: done };
}
