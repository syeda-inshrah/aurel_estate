import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * HMAC-SHA256 webhook signature over `${timestamp}.${nonce}.${body}`.
 * Headers: X-Aurel-Timestamp (unix seconds), X-Aurel-Nonce (random, unique per
 * request, used by the receiver for replay protection), X-Aurel-Signature: v1=<hex>.
 */
export function signPayload(secret: string, timestamp: number, nonce: string, body: string): string {
  return "v1=" + createHmac("sha256", secret).update(`${timestamp}.${nonce}.${body}`).digest("hex");
}

export const newNonce = () => randomBytes(16).toString("hex");

export const MAX_SKEW_SECONDS = 300;

export function verifySignature(
  secret: string,
  headers: { timestamp: string | null; nonce: string | null; signature: string | null },
  body: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): { ok: true } | { ok: false; reason: "missing" | "stale" | "mismatch" } {
  const { timestamp, nonce, signature } = headers;
  if (!timestamp || !nonce || !signature || !/^\d{9,11}$/.test(timestamp) || !/^[a-f0-9]{32}$/.test(nonce)) return { ok: false, reason: "missing" };
  if (Math.abs(nowSec - Number(timestamp)) > MAX_SKEW_SECONDS) return { ok: false, reason: "stale" };
  const expected = Buffer.from(signPayload(secret, Number(timestamp), nonce, body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "mismatch" };
  return { ok: true };
}
