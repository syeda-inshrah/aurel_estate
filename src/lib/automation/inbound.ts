import "server-only";
import type { Repository } from "@/lib/db/sqlite";
import { verifySignature } from "./sign";

/**
 * Verify a signed request from n8n to the app. Uses its own secret
 * (N8N_CALLBACK_SECRET), separate from the outbound webhook secret, plus a
 * 5-minute timestamp window and single-use nonces stored in the database.
 */
export async function verifyInbound(req: Request, repo: Repository, maxBytes = 4_000): Promise<{ ok: true; body: string } | { ok: false; status: number; error: string }> {
  const secret = process.env.N8N_CALLBACK_SECRET;
  if (!secret || secret.length < 24) return { ok: false, status: 503, error: "Inbound automation is not configured" };
  const body = await req.text();
  if (body.length > maxBytes) return { ok: false, status: 413, error: "Body too large" };
  const headers = {
    timestamp: req.headers.get("x-aurel-timestamp"),
    nonce: req.headers.get("x-aurel-nonce"),
    signature: req.headers.get("x-aurel-signature"),
  };
  const v = verifySignature(secret, headers, body);
  if (!v.ok) return { ok: false, status: 401, error: `Signature rejected (${v.reason})` };
  if (!repo.useNonce(headers.nonce!)) return { ok: false, status: 401, error: "Signature rejected (replayed)" };
  return { ok: true, body };
}
