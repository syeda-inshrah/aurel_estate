import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AutomationConfig } from "@/lib/automation/dispatch";
import { readEmailConfig, type EmailConfig } from "@/lib/config";
import { createRepository, openDatabase } from "@/lib/db/sqlite";
import { addDays, todayInTexas } from "@/lib/domain/format";
import { leadCaptureSchema } from "@/lib/domain/lead-capture";
import { viewingSchema } from "@/lib/domain/viewing";

export function tempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aurel-test-"));
  return path.join(dir, "test.db");
}

export const tempRepo = () => createRepository(openDatabase(tempDbPath()));

/** A valid viewing request (fictional data). */
export function validInput(over: Record<string, unknown> = {}) {
  return viewingSchema().parse({
    submissionKey: randomUUID(),
    propertyId: "AE-002",
    name: "Test Person",
    email: "test.person@example.com",
    preferredDate: addDays(todayInTexas(), 3),
    timeWindow: "morning",
    consent: true,
    ...over,
  });
}

/** A valid concierge lead capture (fictional data). */
export function captureInput(over: Record<string, unknown> = {}) {
  return leadCaptureSchema.parse({
    submissionKey: randomUUID(),
    name: "Capture Demo",
    email: "capture.demo@example.com",
    prefs: { city: "Austin", maxBudget: 1_500_000 },
    timeline: "1-3m",
    lifestyle: ["outdoor-living"],
    consent: true,
    marketingConsent: false,
    ...over,
  });
}

export const mockEmail = (over: Partial<EmailConfig> = {}): EmailConfig => ({ ...readEmailConfig({} as NodeJS.ProcessEnv), ...over });
export const simulate = (): AutomationConfig => ({ mode: "simulate", timeoutMs: 500, maxAttempts: 3, backoffMs: [10, 20] });
export const noNetwork = (() => {
  throw new Error("network must not be used");
}) as unknown as typeof fetch;
