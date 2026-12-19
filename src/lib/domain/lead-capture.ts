import { z } from "zod";
import { CITIES, PROPERTY_IDS, PROPERTY_TYPES } from "@/data/properties";
import { LIFESTYLE_TAGS } from "./lifestyle";
import { TIMELINES } from "./qualification";

/** Contact details shared with the concierge, with consent. Validated identically on client and server. */
export const leadCaptureSchema = z
  .object({
    submissionKey: z.uuid({ error: "Missing or invalid submission key. Start the step again." }),
    name: z.string({ error: "Enter a name (demo names are fine)" }).trim().min(2, "Enter a name (demo names are fine)").max(80, "Keep the name under 80 characters"),
    email: z.string({ error: "Enter an email address" }).trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address, such as demo@example.com")),
    phone: z
      .string()
      .trim()
      .max(25)
      .optional()
      .transform((v) => (v ? v : undefined))
      .refine((v) => v === undefined || /^[+()\-.\s\d]{7,25}$/.test(v), "Use digits, spaces and + ( ) - only"),
    prefs: z
      .object({
        city: z.enum([...CITIES, "any"]).optional(),
        maxBudget: z.number().int().min(50_000).max(50_000_000).optional(),
        minBedrooms: z.number().int().min(1).max(10).optional(),
        type: z.enum([...PROPERTY_TYPES, "any"]).optional(),
      })
      .strict()
      .default({}),
    timeline: z.enum(TIMELINES).optional(),
    lifestyle: z.array(z.enum(LIFESTYLE_TAGS)).max(LIFESTYLE_TAGS.length).default([]),
    interestedPropertyIds: z
      .array(z.string().refine((id) => PROPERTY_IDS.includes(id), "Unknown home"))
      .max(6)
      .default([]),
    consent: z.literal(true, "Please agree so we can save your details"),
    marketingConsent: z.boolean().default(false),
    /** Honeypot: real visitors never see or fill this field. */
    website: z.string().max(200).optional(),
  })
  .strict();

export type LeadCaptureInput = z.output<typeof leadCaptureSchema>;

export function captureFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
