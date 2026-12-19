import { after } from "next/server";
import { dispatchQueued } from "@/lib/automation/run";
import { getRepository } from "@/lib/db";
import { readEmailConfig } from "@/lib/config";
import { captureFieldErrors, leadCaptureSchema } from "@/lib/domain/lead-capture";
import { errorJson, json, readJson } from "@/lib/http";
import { captureLead } from "@/lib/leads/service";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { isSameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";

/** Contact details shared through the concierge, with explicit consent. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorJson(403, "Cross-origin request blocked");
  const rl = rateLimit(`leads:${clientKey(req.headers)}`, 6, 10 * 60_000);
  if (!rl.ok) return errorJson(429, "Too many requests. Please wait a few minutes and try again.", { retryAfterSec: rl.retryAfterSec });

  const body = await readJson(req, 4_000);
  if (!body || typeof body !== "object") return errorJson(400, "Send the details as JSON.");
  const website = (body as { website?: unknown }).website;
  if (typeof website === "string" && website.trim() !== "") return errorJson(422, "We could not accept this request.");

  const parsed = leadCaptureSchema.safeParse(body);
  if (!parsed.success) return errorJson(422, "Please check your details.", { fieldErrors: captureFieldErrors(parsed.error) });

  const repo = getRepository();
  let result;
  try {
    result = captureLead(repo, parsed.data);
  } catch (e) {
    console.error("[leads] storage failed:", (e as Error).name);
    return errorJson(503, "Your details could not be saved. Please try again.");
  }
  if (result.queued.emailIds.length || result.queued.jobIds.length) after(() => dispatchQueued(repo, result.queued));
  // The buyer sees a reference only: never their score or tier.
  return json({ reference: result.lead.reference, returning: !result.created, duplicate: result.duplicate, marketingConsent: result.lead.marketingConsent, emailDelivery: readEmailConfig().transport === "mock" ? "mock" : "live" }, result.created ? 201 : 200);
}
