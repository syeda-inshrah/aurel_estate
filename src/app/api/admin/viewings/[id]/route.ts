import { after } from "next/server";
import { z } from "zod";
import { guardAdminApi, UUID_RE } from "@/lib/auth/api";
import { dispatchQueued } from "@/lib/automation/run";
import { getRepository } from "@/lib/db";
import { errorJson, json, readJson } from "@/lib/http";
import { decideViewing } from "@/lib/leads/service";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Ctx) {
  const g = await guardAdminApi(req, { mutation: false });
  if ("error" in g) return g.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorJson(404, "Viewing request not found");
  const repo = getRepository();
  const viewing = repo.getViewing(id);
  if (!viewing) return errorJson(404, "Viewing request not found");
  return json({ viewing, jobs: repo.jobsFor({ viewingId: id }) });
}

const patchSchema = z
  .object({
    action: z.enum(["confirm", "cancel"]),
    note: z.string().trim().max(300, "Keep the note under 300 characters").optional().transform((v) => v || null),
  })
  .strict();

/** Confirm or cancel a request. The buyer is emailed automatically, once per decision. */
export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guardAdminApi(req, { mutation: true });
  if ("error" in g) return g.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return errorJson(404, "Viewing request not found");
  const parsed = patchSchema.safeParse(await readJson(req, 1_000));
  if (!parsed.success) return errorJson(422, parsed.error.issues[0]?.message === "Keep the note under 300 characters" ? "Keep the note under 300 characters" : 'Action must be "confirm" or "cancel"');
  const repo = getRepository();
  const result = decideViewing(repo, id, parsed.data.action, parsed.data.note ?? null);
  if ("error" in result) return errorJson(result.status, result.error);
  after(() => dispatchQueued(repo, result.queued));
  return json({ viewing: result.viewing });
}
