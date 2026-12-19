import { z } from "zod";
import { guardAdminApi, UUID_RE } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { LEAD_STATUSES } from "@/lib/domain/lead";
import { errorJson, json, readJson } from "@/lib/http";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const g = await guardAdminApi(req, { mutation: false });
  if ("error" in g) return g.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorJson(404, "Lead not found");
  const repo = getRepository();
  const lead = repo.getLead(id);
  if (!lead) return errorJson(404, "Lead not found");
  const emails = repo.emailsFor({ leadId: id }).map((e) => ({ ...e, html: undefined, text: undefined })); // metadata only
  return json({ lead, viewings: repo.listViewings({ leadId: id }), emails, jobs: repo.jobsFor({ leadId: id }) });
}

const patchSchema = z.object({ status: z.enum(LEAD_STATUSES) }).strict();

export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guardAdminApi(req, { mutation: true });
  if ("error" in g) return g.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorJson(404, "Lead not found");
  const parsed = patchSchema.safeParse(await readJson(req, 500));
  if (!parsed.success) return errorJson(422, `Status must be one of: ${LEAD_STATUSES.join(", ")}`);
  const lead = getRepository().updateLead(id, { status: parsed.data.status });
  if (!lead) return errorJson(404, "Lead not found");
  return json({ lead });
}
