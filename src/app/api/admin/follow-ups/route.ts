import { guardAdminApi } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { json } from "@/lib/http";
import { runFollowUps } from "@/lib/leads/follow-ups";

export const runtime = "nodejs";

/** Run the follow-up check now (the same job the n8n schedule triggers). */
export async function POST(req: Request) {
  const g = await guardAdminApi(req, { mutation: true });
  if ("error" in g) return g.error;
  return json(await runFollowUps(getRepository(), "admin"));
}
