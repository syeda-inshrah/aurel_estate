import { guardAdminApi } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { parseLeadFilter } from "@/lib/domain/admin-filters";
import { json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const g = await guardAdminApi(req, { mutation: false });
  if ("error" in g) return g.error;
  const repo = getRepository();
  const filter = parseLeadFilter(Object.fromEntries(new URL(req.url).searchParams));
  return json({ stats: repo.stats().leads, leads: repo.listLeads(filter) });
}
