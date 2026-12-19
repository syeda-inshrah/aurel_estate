import { guardAdminApi } from "@/lib/auth/api";
import { retryAllFailed } from "@/lib/automation/run";
import { getRepository } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const g = await guardAdminApi(req, { mutation: true });
  if ("error" in g) return g.error;
  return json(await retryAllFailed(getRepository()));
}
