import { after } from "next/server";
import { getPropertyById } from "@/data/properties";
import { dispatchQueued } from "@/lib/automation/run";
import { getRepository } from "@/lib/db";
import type { Receipt } from "@/lib/domain/lead";
import { fieldErrors, viewingSchema } from "@/lib/domain/viewing";
import { errorJson, json, readJson } from "@/lib/http";
import { submitViewing } from "@/lib/leads/service";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { isSameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorJson(403, "Cross-origin request blocked");
  const rl = rateLimit(`viewings:${clientKey(req.headers)}`, 8, 10 * 60_000);
  if (!rl.ok) return errorJson(429, "Too many requests. Please wait a few minutes and try again.", { retryAfterSec: rl.retryAfterSec });

  const body = await readJson(req);
  if (!body || typeof body !== "object") return errorJson(400, "Send the form as JSON.");

  // Honeypot: a hidden field only automated form-fillers complete.
  const website = (body as { website?: unknown }).website;
  if (typeof website === "string" && website.trim() !== "") return errorJson(422, "We could not accept this request.");

  const parsed = viewingSchema().safeParse(body);
  if (!parsed.success) return errorJson(422, "Please correct the highlighted fields.", { fieldErrors: fieldErrors(parsed.error) });

  const repo = getRepository();
  let result;
  try {
    result = submitViewing(repo, parsed.data);
  } catch (e) {
    console.error("[viewings] storage failed:", (e as Error).name); // no PII in logs
    return errorJson(503, "Your request could not be saved. Your details are still in the form; please try again.");
  }

  const { viewing, duplicate, queued } = result;
  const receipt: Receipt = {
    reference: viewing.reference,
    propertyId: viewing.propertyId,
    propertyName: getPropertyById(viewing.propertyId)?.name ?? viewing.propertyId,
    preferredDate: viewing.preferredDate,
    timeWindow: viewing.timeWindow,
    status: viewing.status,
    createdAt: viewing.createdAt,
  };
  // Emails and n8n run after the response; the request is already stored, so
  // the visitor is never kept waiting on (or affected by) automation.
  if (queued.emailIds.length || queued.jobIds.length) after(() => dispatchQueued(repo, queued));
  return json({ receipt, duplicate }, duplicate ? 200 : 201);
}
