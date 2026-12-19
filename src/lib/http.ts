import { NextResponse } from "next/server";

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

export const errorJson = (status: number, message: string, extra: Record<string, unknown> = {}) => json({ error: message, ...extra }, status);

/** Read a JSON body with a hard size cap; returns undefined on any problem. */
export async function readJson(req: Request, maxBytes = 8_000): Promise<unknown | undefined> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) return undefined;
  const text = await req.text();
  if (text.length > maxBytes) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
