/**
 * CSRF defence for state-changing requests: the browser-supplied Origin (or
 * Referer) must match the host the request was sent to, or APP_URL.
 */
export function isSameOrigin(req: Request): boolean {
  const host = req.headers.get("host");
  const source = req.headers.get("origin") ?? req.headers.get("referer");
  if (!source || !host) return false;
  let origin: URL;
  try {
    origin = new URL(source);
  } catch {
    return false;
  }
  if (origin.host === host) return true;
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    try {
      return new URL(appUrl).origin === origin.origin;
    } catch {
      return false;
    }
  }
  return false;
}
