import { describe, expect, it } from "vitest";
import { redactPersonalData } from "@/lib/concierge/ai";
import { parseEmailFilter, parseJobFilter } from "@/lib/domain/admin-filters";
import { leadCaptureSchema } from "@/lib/domain/lead-capture";
import { qualifyLead, QUALIFICATION_RULES } from "@/lib/domain/qualification";

const base = { viewingRequested: false, budgetUsd: null, matchingHomes: 0, phoneProvided: false };

describe("lead qualification (transparent rules)", () => {
  it("scores intent and fit, with a reason for every point", () => {
    const q = qualifyLead({ timeline: "asap", viewingRequested: true, budgetUsd: 1_200_000, matchingHomes: 2, phoneProvided: true });
    expect(q).toMatchObject({ tier: "hot", score: 85 });
    expect(q.reasons.reduce((s, r) => s + r.points, 0)).toBe(q.score);
  });
  it("uses the documented thresholds", () => {
    expect(qualifyLead({ ...base, timeline: "1-3m", viewingRequested: true }).tier).toBe("warm"); // 55
    expect(qualifyLead({ ...base, timeline: "1-3m", viewingRequested: true, phoneProvided: true }).tier).toBe("hot"); // 60
    expect(qualifyLead({ ...base, timeline: "1-3m" }).tier).toBe("warm"); // 30
    expect(qualifyLead({ ...base, timeline: "3-6m", phoneProvided: true }).tier).toBe("cold"); // 20
    expect(qualifyLead({ ...base }).tier).toBe("cold");
  });
  it("a buyer who is just browsing is never Hot", () => {
    const q = qualifyLead({ timeline: "browsing", viewingRequested: true, budgetUsd: 2_000_000, matchingHomes: 5, phoneProvided: true });
    expect(q.score).toBe(45);
    expect(q.tier).toBe("warm");
  });
  it("a stated budget that fits nothing earns fewer points than one that fits", () => {
    expect(qualifyLead({ ...base, budgetUsd: 100_000, matchingHomes: 0 }).score).toBe(5);
    expect(qualifyLead({ ...base, budgetUsd: 900_000, matchingHomes: 1 }).score).toBe(15);
  });
  it("takes no personal or protected characteristic as input", () => {
    // The input type is the whole contract: timeline, viewing, budget fit, phone presence. Lifestyle is not scored.
    expect(Object.keys(base).sort()).toEqual(["budgetUsd", "matchingHomes", "phoneProvided", "viewingRequested"]);
    const scored = QUALIFICATION_RULES.filter((r) => !r.startsWith("Never scored"));
    expect(scored.join(" ")).not.toMatch(/\b(age|gender|race|ethnicity|religion|family|origin|disability)\b/i);
    expect(QUALIFICATION_RULES.at(-1)).toMatch(/^Never scored: .*age.*religion.*disability/);
  });
});

describe("lead capture validation", () => {
  const ok = { submissionKey: "00000000-0000-4000-8000-000000000001", name: "Jo Demo", email: "Jo@Example.com", consent: true };
  it("requires consent and a valid email; normalises email; defaults marketing to false", () => {
    expect(leadCaptureSchema.parse(ok)).toMatchObject({ email: "jo@example.com", marketingConsent: false, lifestyle: [], prefs: {} });
    expect(leadCaptureSchema.safeParse({ ...ok, consent: false }).success).toBe(false);
    expect(leadCaptureSchema.safeParse({ ...ok, email: "nope" }).success).toBe(false);
    expect(leadCaptureSchema.safeParse({ ...ok, phone: "call me maybe" }).success).toBe(false);
    expect(leadCaptureSchema.safeParse({ ...ok, lifestyle: ["yacht"] }).success).toBe(false);
    expect(leadCaptureSchema.safeParse({ ...ok, isAdmin: true }).success).toBe(false);
  });
});

describe("privacy helpers", () => {
  it("redacts emails and phone numbers before text is sent to an AI provider", () => {
    const out = redactPersonalData("I'm jo@example.com, call +1 (512) 555-0142, Austin under 1.2M, 3 beds");
    expect(out).not.toContain("jo@example.com");
    expect(out).not.toContain("555-0142");
    expect(out).toContain("Austin under 1.2M, 3 beds");
  });
  it("admin email and job filters ignore unknown values", () => {
    expect(parseEmailFilter({ state: "mocked", template: "evil", q: " x " })).toEqual({ state: "mocked", template: undefined, q: "x" });
    expect(parseJobFilter({ state: "DROP TABLE", event: "admin.alert" })).toEqual({ state: undefined, eventType: "admin.alert" });
  });
});
