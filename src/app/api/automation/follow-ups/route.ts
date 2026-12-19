import { verifyInbound } from "@/lib/automation/inbound";
import { getRepository } from "@/lib/db";
import { errorJson, json } from "@/lib/http";
import { runFollowUps } from "@/lib/leads/follow-ups";
import { rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/**
 * Called by the n8n "buyer follow-ups" workflow on its schedule. The app, not
 * n8n, decides who is due, so consent and opt-out rules live in one place.
 */
export async function POST(req: Request) {
  if (!rateLimit("inbound:follow-ups", 30, 60 * 60_000).ok) return errorJson(429, "Too many requests");
  const repo = getRepository();
  const v = await verifyInbound(req, repo);
  if (!v.ok) return errorJson(v.status, v.error);
  const result = await runFollowUps(repo, "n8n-schedule");
  return json({ ok: true, result: "completed", queued: result.queued });
}
