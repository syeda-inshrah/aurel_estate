import { getRepository } from "@/lib/db";
import { errorJson, json } from "@/lib/http";
import { unsubscribe } from "@/lib/leads/service";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/**
 * Opt out of recommendations and follow-ups. Accepts the token from the query
 * string (RFC 8058 one-click "List-Unsubscribe-Post") or a JSON body (the
 * /unsubscribe page). The token only allows unsubscribing; it reveals nothing.
 */
export async function POST(req: Request) {
  const rl = rateLimit(`unsubscribe:${clientKey(req.headers)}`, 20, 10 * 60_000);
  if (!rl.ok) return errorJson(429, "Too many requests. Please wait a few minutes.");
  let token = new URL(req.url).searchParams.get("token") ?? "";
  if (!token && (req.headers.get("content-type") ?? "").includes("application/json")) {
    const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
    token = typeof body?.token === "string" ? body.token : "";
  }
  const result = unsubscribe(getRepository(), token.slice(0, 100));
  if (!result.ok) return errorJson(404, "This unsubscribe link is not valid. It may have been copied incompletely.");
  return json({ ok: true, alreadyUnsubscribed: Boolean(result.alreadyUnsubscribed) });
}
