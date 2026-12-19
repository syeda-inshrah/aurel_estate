import { describe, expect, it, vi } from "vitest";
import { aiConfigured, extractWithAI } from "@/lib/concierge/ai";

const env = (o: Record<string, string>) => ({ ...o }) as unknown as NodeJS.ProcessEnv;
const reply = (obj: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(obj) } }] }), { status }));
const E = env({ GROQ_API_KEY: "k", GROQ_MODEL: "openai/gpt-oss-20b" });

describe("Groq adapter (mocked HTTP)", () => {
  it("is disabled without both key and model", async () => {
    expect(aiConfigured(env({}))).toBe(false);
    expect(aiConfigured(env({ GROQ_API_KEY: "k" }))).toBe(false);
    const f = vi.fn();
    expect(await extractWithAI("Austin", env({ GROQ_API_KEY: "k" }), f as never)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("validates structured output and maps it to preferences, timeline and lifestyle", async () => {
    const f = reply({ city: "Austin", maxBudgetUsd: 1200000, minBedrooms: 3, type: null, timeline: "asap", lifestyle: ["pool"] });
    const out = await extractWithAI("Austin under 1.2M, 3 beds, pool, buying now", E, f as never);
    expect(out).toEqual({ prefs: { city: "Austin", maxBudget: 1200000, minBedrooms: 3 }, timeline: "asap", lifestyle: ["pool"] });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer k");
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("openai/gpt-oss-20b");
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
  });
  it("uses JSON-object mode for other models, and falls back to it when json_schema is refused", async () => {
    const f = reply({ city: "Dallas", maxBudgetUsd: null, minBedrooms: null, type: null, timeline: null, lifestyle: null });
    await extractWithAI("Dallas", env({ GROQ_API_KEY: "k", GROQ_MODEL: "llama-3.1-8b-instant" }), f as never);
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body)).response_format).toEqual({ type: "json_object" });

    const ok = await reply({ city: "Dallas", maxBudgetUsd: null, minBedrooms: null, type: null, timeline: null, lifestyle: null })();
    const g = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 400 })).mockResolvedValueOnce(ok);
    expect(await extractWithAI("Dallas", E, g as never)).toEqual({ prefs: { city: "Dallas" } });
    expect(JSON.parse(String((g.mock.calls[1] as unknown as [string, RequestInit])[1].body)).response_format).toEqual({ type: "json_object" });
  });
  it("redacts contact details before sending", async () => {
    const f = reply({ city: null, maxBudgetUsd: null, minBedrooms: null, type: null, timeline: null, lifestyle: null });
    await extractWithAI("I'm jo@example.com, +1 512 555 0142, Austin", E, f as never);
    const sent = String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body);
    expect(sent).not.toContain("jo@example.com");
    expect(sent).not.toContain("555 0142");
  });
  it("rejects invented or out-of-range values and falls back (null)", async () => {
    expect(await extractWithAI("x", E, reply({ city: "Paris", maxBudgetUsd: null, minBedrooms: null, type: null }) as never)).toBeNull();
    expect(await extractWithAI("x", E, reply({ city: null, maxBudgetUsd: 5, minBedrooms: null, type: null }) as never)).toBeNull();
    expect(await extractWithAI("x", E, reply({ lifestyle: ["yacht"] }) as never)).toBeNull();
    expect(await extractWithAI("x", E, reply({}, 500) as never)).toBeNull();
    expect(await extractWithAI("x", E, vi.fn(async () => { throw new Error("network"); }) as never)).toBeNull();
  });
  it("refuses a suspicious model identifier", async () => {
    const f = vi.fn();
    expect(await extractWithAI("x", env({ GROQ_API_KEY: "k", GROQ_MODEL: "../../evil" }), f as never)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
