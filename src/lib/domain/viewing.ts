import { z } from "zod";
import { PROPERTY_IDS } from "@/data/properties";
import { addDays, todayInTexas } from "./format";
import { TIMELINES } from "./qualification";

export const TIME_WINDOWS = {
  morning: "Morning, 9:00 am – 12:00 pm CT",
  midday: "Midday, 12:00 pm – 3:00 pm CT",
  afternoon: "Afternoon, 3:00 pm – 6:00 pm CT",
} as const;
export type TimeWindow = keyof typeof TIME_WINDOWS;

export const MAX_DAYS_AHEAD = 180;

function isRealDate(s: string): boolean {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Earliest and latest selectable dates, in Texas time. Today is excluded. */
export function dateBounds(now: Date = new Date()) {
  const today = todayInTexas(now);
  return { min: addDays(today, 1), max: addDays(today, MAX_DAYS_AHEAD) };
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .optional()
    .transform((v) => (v ? v : undefined));

export function viewingSchema(now: Date = new Date()) {
  const { min, max } = dateBounds(now);
  return z
    .object({
      submissionKey: z.uuid({ error: "Missing or invalid submission key. Reload the page and try again." }),
      propertyId: z.string({ error: "Choose one of the demo homes" }).refine((id) => PROPERTY_IDS.includes(id), "Choose one of the demo homes"),
      name: z.string({ error: "Enter a name (demo names are fine)" }).trim().min(2, "Enter a name (demo names are fine)").max(80, "Keep the name under 80 characters"),
      email: z.string({ error: "Enter an email address, such as demo@example.com" }).trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address, such as demo@example.com")),
      phone: z
        .string()
        .trim()
        .max(25)
        .optional()
        .transform((v) => (v ? v : undefined))
        .refine((v) => v === undefined || /^[+()\-.\s\d]{7,25}$/.test(v), "Use digits, spaces and + ( ) - only"),
      preferredDate: z
        .string({ error: "Choose a date" })
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
        .refine(isRealDate, "Choose a real calendar date")
        .refine((d) => d >= min, "Choose a future date (tomorrow or later, Texas time)")
        .refine((d) => d <= max, `Choose a date within the next ${MAX_DAYS_AHEAD} days`),
      timeWindow: z.enum(Object.keys(TIME_WINDOWS) as [TimeWindow, ...TimeWindow[]], "Choose a time window"),
      budgetUsd: z
        .number()
        .int("Use whole dollars")
        .min(50_000, "Budgets start at $50,000")
        .max(50_000_000, "Budgets up to $50,000,000 are supported")
        .optional()
        .nullable()
        .transform((v) => v ?? undefined),
      preferences: optionalText(300),
      notes: optionalText(1000),
      timeline: z.enum(TIMELINES, "Choose a buying timeline").optional(),
      consent: z.literal(true, "Please confirm you are submitting demo information"),
      /** Optional, separate opt-in for recommendations and follow-up emails. */
      marketingConsent: z.boolean().optional().default(false),
      /** Honeypot: real visitors never see or fill this field. */
      website: z.string().max(200).optional(),
    })
    .strict();
}

export type ViewingInput = z.output<ReturnType<typeof viewingSchema>>;
export type ViewingFieldErrors = Partial<Record<keyof ViewingInput | "form", string>>;

export function fieldErrors(error: z.ZodError): ViewingFieldErrors {
  const out: ViewingFieldErrors = {};
  for (const issue of error.issues) {
    const key = (issue.path[0] as keyof ViewingInput) ?? "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
