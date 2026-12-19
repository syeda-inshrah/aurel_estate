import { z } from "zod";
import { verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { startSession } from "@/lib/auth/session";
import { getRepository } from "@/lib/db";
import { errorJson, json, readJson } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { isSameOrigin } from "@/lib/security/same-origin";

export const runtime = "nodejs";

const schema = z.object({ email: z.string().trim().toLowerCase().max(254), password: z.string().min(1).max(72) }).strict();

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return errorJson(403, "Cross-origin request blocked");
  const ip = clientKey(req.headers);
  const parsed = schema.safeParse(await readJson(req, 2_000));
  if (!parsed.success) return errorJson(400, "Enter your email and password.");
  const { email, password } = parsed.data;

  const byIp = rateLimit(`login-ip:${ip}`, 10, 15 * 60_000);
  const byEmail = rateLimit(`login-email:${email}`, 5, 15 * 60_000);
  if (!byIp.ok || !byEmail.ok) return errorJson(429, "Too many sign-in attempts. Wait 15 minutes and try again.");

  const repo = getRepository();
  if (repo.adminCount() === 0) return errorJson(503, "No admin account exists yet. Create one with: npm run admin:create");

  const admin = repo.getAdminByEmail(email);
  const ok = admin ? await verifyPassword(password, admin.passwordHash) : await verifyAgainstDummy(password);
  if (!admin || !ok) return errorJson(401, "Email or password is incorrect.");

  await startSession(admin.id, req);
  return json({ ok: true });
}
