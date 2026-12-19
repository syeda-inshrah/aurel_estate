import bcrypt from "bcryptjs";

export const MIN_PASSWORD_LENGTH = 12;
const COST = 12;

export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  if (pw.length > 72) return "Use at most 72 characters (bcrypt limit)";
  if (/^(.)\1+$/.test(pw)) return "Choose a less predictable password";
  return null;
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, COST);
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

/** Constant-ish work for unknown users so login timing does not reveal valid emails. */
let dummyHash: Promise<string> | undefined;
export async function verifyAgainstDummy(pw: string): Promise<false> {
  dummyHash ??= bcrypt.hash("aurel-dummy-password-for-timing", COST);
  await bcrypt.compare(pw, await dummyHash);
  return false;
}
