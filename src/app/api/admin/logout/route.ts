import { endSession } from "@/lib/auth/session";
import { errorJson, json } from "@/lib/http";
import { isSameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorJson(403, "Cross-origin request blocked");
  await endSession();
  return json({ ok: true });
}
