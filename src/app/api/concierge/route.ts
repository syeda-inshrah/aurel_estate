import { conciergeRequestSchema, conciergeTurn } from "@/lib/concierge/engine";
import { aiConfigured, extractWithAI } from "@/lib/concierge/ai";
import { errorJson, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { isSameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorJson(403, "Cross-origin request blocked");
  const rl = rateLimit(`concierge:${clientKey(req.headers)}`, 40, 60_000);
  if (!rl.ok) return errorJson(429, "You're sending messages quickly. Please wait a moment.", { retryAfterSec: rl.retryAfterSec });

  const body = await readJson(req, 4_000);
  const parsed = conciergeRequestSchema.safeParse(body);
  if (!parsed.success) return errorJson(400, "That message could not be read. Keep it under 280 characters and try again.");

  const request = parsed.data;
  if (request.message && aiConfigured()) {
    // Only the visitor's (redacted) message is sent: never listings, leads or admin data.
    const extracted = await extractWithAI(request.message);
    if (extracted) return json(conciergeTurn(request, { mode: "ai", extracted }));
    return json(conciergeTurn(request, { mode: "rule", notice: "The AI assistant is unavailable right now, so the guided rule-based concierge answered." }));
  }
  return json(conciergeTurn(request, { mode: "rule" }));
}
