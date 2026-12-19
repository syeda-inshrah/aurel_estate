import "server-only";
import { errorJson } from "@/lib/http";
import { isSameOrigin } from "@/lib/security/same-origin";
import { getAdminSession } from "./session";

/**
 * Guard for admin API routes. Returns an error Response, or the session.
 * Mutations additionally require a same-origin request (CSRF defence).
 */
export async function guardAdminApi(req: Request, { mutation }: { mutation: boolean }) {
  if (mutation && !isSameOrigin(req)) return { error: errorJson(403, "Cross-origin request blocked") } as const;
  const session = await getAdminSession();
  if (!session) return { error: errorJson(401, "Sign in required") } as const;
  return { session } as const;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
