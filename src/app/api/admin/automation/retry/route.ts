import { z } from "zod";
import { guardAdminApi, UUID_RE } from "@/lib/auth/api";
import { processJob, readAutomationConfig } from "@/lib/automation/dispatch";
import { getRepository } from "@/lib/db";
import { deliverEmail } from "@/lib/email/deliver";
import { errorJson, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

const schema = z.object({ kind: z.enum(["job", "email"]), id: z.string().regex(UUID_RE) }).strict();

/** Manual, idempotent retry of one webhook job or email (pending, failed or unknown only). */
export async function POST(req: Request) {
  const g = await guardAdminApi(req, { mutation: true });
  if ("error" in g) return g.error;
  const parsed = schema.safeParse(await readJson(req, 300));
  if (!parsed.success) return errorJson(422, "Specify kind (job or email) and a valid id");
  const repo = getRepository();
  const { kind, id } = parsed.data;
  if (kind === "job") {
    const job = repo.getJob(id);
    if (!job) return errorJson(404, "Automation job not found");
    const outcome = await processJob(repo, id, readAutomationConfig(), fetch, { retryable: ["pending", "failed", "unknown"] });
    if (!outcome) return errorJson(409, `This job is ${job.state}; nothing to retry.`);
    return json({ outcome });
  }
  const email = repo.getEmail(id);
  if (!email) return errorJson(404, "Email not found");
  const outcome = await deliverEmail(repo, id, {}, { retryable: ["pending", "failed", "unknown"] });
  if (!outcome) return errorJson(409, `This email is ${email.state}; nothing to retry.`);
  return json({ outcome });
}
