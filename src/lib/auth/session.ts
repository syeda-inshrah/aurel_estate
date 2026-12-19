import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getRepository } from "@/lib/db";

export const SESSION_COOKIE = "aurel_admin_session";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function sessionHours() {
  const h = Number(process.env.ADMIN_SESSION_HOURS);
  return Number.isFinite(h) && h > 0 && h <= 24 ? h : 8;
}

/** Secure cookies whenever the site is served over HTTPS. */
function isHttps(req?: Request) {
  if (req) {
    const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
    if (proto === "https") return true;
  }
  return (process.env.APP_URL ?? "").startsWith("https://");
}

export async function startSession(adminId: number, req?: Request) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + sessionHours() * 3600_000);
  getRepository().createSession(hashToken(token), adminId, expires);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: isHttps(req),
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) getRepository().deleteSession(hashToken(token));
  jar.delete(SESSION_COOKIE);
}

export async function getAdminSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  return getRepository().getSession(hashToken(token));
}

/** For pages: redirect to the login screen when not signed in. */
export async function requireAdminPage() {
  const s = await getAdminSession();
  if (!s) redirect("/admin/login");
  return s;
}
