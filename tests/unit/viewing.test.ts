import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/domain/csv";
import { addDays, todayInTexas } from "@/lib/domain/format";
import { dateBounds, viewingSchema } from "@/lib/domain/viewing";
import { rateLimit, resetRateLimits } from "@/lib/security/rate-limit";

const base = () => ({
  submissionKey: randomUUID(), propertyId: "AE-001", name: "Jordan Sample", email: "Jordan@Example.com",
  preferredDate: addDays(todayInTexas(), 2), timeWindow: "midday", consent: true,
});

describe("viewing request validation", () => {
  it("accepts a valid request and normalises email", () => {
    const r = viewingSchema().safeParse(base());
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("jordan@example.com");
  });
  it.each([
    ["unknown property", { propertyId: "AE-999" }],
    ["missing consent", { consent: false }],
    ["bad email", { email: "not-an-email" }],
    ["short name", { name: "J" }],
    ["past date", { preferredDate: "2020-01-01" }],
    ["today (Texas)", { preferredDate: todayInTexas() }],
    ["too far ahead", { preferredDate: addDays(todayInTexas(), 400) }],
    ["impossible date", { preferredDate: "2027-02-30" }],
    ["malformed date", { preferredDate: "next tuesday" }],
    ["bad window", { timeWindow: "midnight" }],
    ["bad key", { submissionKey: "123" }],
    ["tiny budget", { budgetUsd: 10 }],
    ["fractional budget", { budgetUsd: 500000.5 }],
    ["bad phone", { phone: "call me maybe" }],
    ["long notes", { notes: "x".repeat(1001) }],
    ["unexpected field", { isAdmin: true }],
  ])("rejects %s", (_, over) => {
    expect(viewingSchema().safeParse({ ...base(), ...over }).success).toBe(false);
  });
  it("computes future-only bounds in Texas time", () => {
    // 2026-12-17 03:00 UTC is still 16 Dec in Chicago.
    const b = dateBounds(new Date("2026-12-17T03:00:00Z"));
    expect(b.min).toBe("2026-12-17");
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas and quotes special characters", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+1 555")).toBe("'+1 555");
    expect(csvCell("@SUM")).toBe("'@SUM");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell(null)).toBe("");
    expect(toCsv([["a", "b"], [1, "=x"]])).toBe("a,b\r\n1,'=x\r\n");
  });
});

describe("viewing schema: optional timeline and follow-up opt-in", () => {
  it("defaults marketing consent to false and accepts a known timeline only", () => {
    const ok = viewingSchema().parse({ ...base(), timeline: "1-3m" });
    expect(ok).toMatchObject({ timeline: "1-3m", marketingConsent: false });
    expect(viewingSchema().safeParse({ ...base(), timeline: "tomorrow" }).success).toBe(false);
  });
});

describe("rate limiter", () => {
  it("allows up to the limit within a window, then blocks until reset", () => {
    resetRateLimits();
    const t = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, t).ok).toBe(true);
    expect(rateLimit("k", 3, 1000, t).ok).toBe(false);
    expect(rateLimit("k", 3, 1000, t + 1001).ok).toBe(true);
  });
});
