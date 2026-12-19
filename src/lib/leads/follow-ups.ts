import type { Repository } from "@/lib/db/sqlite";
import { dispatchQueued } from "@/lib/automation/run";
import type { DeliverDeps } from "@/lib/email/deliver";
import { queueDueFollowUps } from "./service";

/** Queue and send due follow-up reminders; logged as one run in the execution history. */
export async function runFollowUps(repo: Repository, trigger: "n8n-schedule" | "admin" | "cli", now = new Date(), deps: DeliverDeps = {}) {
  const started = Date.now();
  const { leadIds, queued } = queueDueFollowUps(repo, now);
  await dispatchQueued(repo, queued, deps);
  repo.logRun({ kind: "follow-up-sweep", label: `follow-ups (${trigger})`, outcome: "completed", durationMs: Date.now() - started, detail: `${leadIds.length} follow-up${leadIds.length === 1 ? "" : "s"} queued` });
  return { queued: leadIds.length };
}
