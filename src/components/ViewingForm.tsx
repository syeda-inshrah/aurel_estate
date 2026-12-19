"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PROPERTIES } from "@/data/properties";
import { addDays, formatIsoDateLong, formatUsd } from "@/lib/domain/format";
import type { Receipt } from "@/lib/domain/lead";
import { TIMELINE_LABELS, TIMELINES, type Timeline } from "@/lib/domain/qualification";
import { fieldErrors, TIME_WINDOWS, viewingSchema, type TimeWindow, type ViewingFieldErrors } from "@/lib/domain/viewing";

export const RECEIPT_KEY = "aurel-last-receipt";

interface Values {
  propertyId: string;
  name: string;
  email: string;
  phone: string;
  preferredDate: string;
  timeWindow: TimeWindow | "";
  budget: string;
  preferences: string;
  notes: string;
  timeline: Timeline | "";
  consent: boolean;
  marketingConsent: boolean;
  website: string;
}

const FIELD_ORDER: (keyof ViewingFieldErrors)[] = ["propertyId", "name", "email", "phone", "preferredDate", "timeWindow", "budgetUsd", "timeline", "preferences", "notes", "consent"];
const FIELD_IDS: Partial<Record<keyof ViewingFieldErrors, string>> = {
  propertyId: "v-property", name: "v-name", email: "v-email", phone: "v-phone", preferredDate: "v-date",
  timeWindow: "v-window-morning", budgetUsd: "v-budget", timeline: "v-timeline", preferences: "v-prefs", notes: "v-notes", consent: "v-consent",
};

function FieldError({ k, errors }: { k: keyof ViewingFieldErrors; errors: ViewingFieldErrors }) {
  if (!errors[k]) return null;
  return (
    <p id={`${FIELD_IDS[k]}-error`} className="field-error">
      {errors[k]}
    </p>
  );
}

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

export function ViewingForm({
  initial,
  bounds,
  todayTexas,
}: {
  initial: { propertyId: string; budget: string; fromConcierge: boolean };
  bounds: { min: string; max: string };
  todayTexas: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    propertyId: initial.propertyId, name: "", email: "", phone: "", preferredDate: "", timeWindow: "",
    budget: initial.budget, preferences: "", notes: "", timeline: "", consent: false, marketingConsent: false, website: "",
  });
  const [errors, setErrors] = useState<ViewingFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submissionKey = useRef<string>("");
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    submissionKey.current = newKey();
  }, []);

  const set = <K extends keyof Values>(k: K, v: Values[K]) => setValues((s) => ({ ...s, [k]: v }));

  const fillSample = () =>
    setValues((s) => ({
      ...s,
      propertyId: s.propertyId || "AE-002",
      name: "Jordan Sample",
      email: "jordan.sample@example.com",
      phone: "+1 512 555 0142",
      preferredDate: addDays(bounds.min, 6),
      timeWindow: "afternoon",
      budget: s.budget || "1200000",
      preferences: "Open-plan living, a terrace",
      notes: "Demo request using sample data.",
      timeline: "1-3m",
      consent: true,
    }));

  const payload = () => ({
    submissionKey: submissionKey.current,
    propertyId: values.propertyId,
    name: values.name,
    email: values.email,
    phone: values.phone || undefined,
    preferredDate: values.preferredDate,
    timeWindow: values.timeWindow,
    budgetUsd: values.budget ? Number(values.budget.replace(/[^\d]/g, "")) || -1 : undefined,
    preferences: values.preferences || undefined,
    notes: values.notes || undefined,
    timeline: values.timeline || undefined,
    consent: values.consent,
    marketingConsent: values.marketingConsent,
    website: values.website || undefined,
  });

  const showErrors = (errs: ViewingFieldErrors, message: string) => {
    setErrors(errs);
    setFormError(message);
    requestAnimationFrame(() => summaryRef.current?.focus());
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return; // prevents double submission
    const body = payload();
    const check = viewingSchema().safeParse(body);
    if (!check.success) return showErrors(fieldErrors(check.error), "Please correct the highlighted fields.");

    setSubmitting(true);
    setErrors({});
    setFormError(null);
    try {
      const res = await fetch("/api/viewings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as { receipt?: Receipt; duplicate?: boolean; error?: string; fieldErrors?: ViewingFieldErrors } | null;
      if (res.ok && data?.receipt) {
        sessionStorage.setItem(RECEIPT_KEY, JSON.stringify({ ...data.receipt, duplicate: Boolean(data.duplicate) }));
        router.push("/request/success");
        return; // keep the button disabled while navigating
      }
      showErrors(data?.fieldErrors ?? {}, data?.error ?? "Your request could not be sent. Your details are still here; please try again.");
    } catch {
      showErrors({}, "Your request could not be sent, possibly because the connection dropped. Your details are still here; please try again.");
    }
    setSubmitting(false); // same submission key is reused on retry, so a retry cannot duplicate
  };

  const errorList = FIELD_ORDER.filter((k) => errors[k]);
  const err = (k: keyof ViewingFieldErrors) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${FIELD_IDS[k]}-error` } : {});

  const selected = PROPERTIES.find((p) => p.id === values.propertyId);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8" aria-describedby="form-intro">
      <div id="form-intro" className="flex flex-col gap-4 border-l-2 border-bronze bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.95rem]">
          <strong className="font-semibold">Use fictional details.</strong> This demo stores what you enter on this computer only. Please don’t submit real
          personal information.
        </p>
        <button type="button" onClick={fillSample} className="btn btn-outline min-h-11 shrink-0 px-4 text-sm">
          Fill with sample data
        </button>
      </div>

      {formError && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="border border-error bg-white p-5 outline-none">
          <p className="font-semibold text-error">{formError}</p>
          {errorList.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.95rem]">
              {errorList.map((k) => (
                <li key={k}>
                  <a href={`#${FIELD_IDS[k]}`} className="text-error underline underline-offset-2">
                    {errors[k]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <fieldset className="space-y-5">
        <legend className="mb-4 font-display text-3xl">The home</legend>
        <div>
          <label htmlFor="v-property" className="field-label">
            Demo home <span className="font-normal text-stone">(required)</span>
          </label>
          <select id="v-property" className="field" value={values.propertyId} onChange={(e) => set("propertyId", e.target.value)} {...err("propertyId")}>
            <option value="">Choose a home</option>
            {PROPERTIES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}, {p.city} ({formatUsd(p.priceUsd)})
              </option>
            ))}
          </select>
          <FieldError k="propertyId" errors={errors} />
          {initial.fromConcierge && selected && <p className="field-hint">Selected from the concierge. You can change it here.</p>}
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-4 font-display text-3xl">Preferred time</legend>
        <p className="text-sm text-stone">
          All times are Texas time (Central, America/Chicago). Today in Texas is {formatIsoDateLong(todayTexas)}. Choose tomorrow or later.
        </p>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="v-date" className="field-label">
              Preferred date <span className="font-normal text-stone">(required)</span>
            </label>
            <input id="v-date" type="date" className="field" min={bounds.min} max={bounds.max} value={values.preferredDate} onChange={(e) => set("preferredDate", e.target.value)} {...err("preferredDate")} />
            <FieldError k="preferredDate" errors={errors} />
          </div>
        </div>
        <fieldset {...(errors.timeWindow ? { "aria-describedby": "v-window-morning-error" } : {})}>
          <legend className="field-label">
            Time window <span className="font-normal text-stone">(required)</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.entries(TIME_WINDOWS) as [TimeWindow, string][]).map(([k, label]) => (
              <label
                key={k}
                htmlFor={`v-window-${k}`}
                className={`flex min-h-12 cursor-pointer items-center gap-3 border bg-white px-3.5 py-2.5 text-[0.95rem] ${values.timeWindow === k ? "border-forest" : "border-[#bdb4a3]"}`}
              >
                <input id={`v-window-${k}`} type="radio" name="timeWindow" value={k} checked={values.timeWindow === k} onChange={() => set("timeWindow", k)} className="h-4 w-4 accent-forest" />
                {label}
              </label>
            ))}
          </div>
          <FieldError k="timeWindow" errors={errors} />
        </fieldset>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-4 font-display text-3xl">Your details</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="v-name" className="field-label">
              Name <span className="font-normal text-stone">(required)</span>
            </label>
            <input id="v-name" className="field" autoComplete="off" maxLength={80} value={values.name} onChange={(e) => set("name", e.target.value)} {...err("name")} />
            <FieldError k="name" errors={errors} />
          </div>
          <div>
            <label htmlFor="v-email" className="field-label">
              Email <span className="font-normal text-stone">(required)</span>
            </label>
            <input id="v-email" type="email" className="field" autoComplete="off" maxLength={254} placeholder="name@example.com" value={values.email} onChange={(e) => set("email", e.target.value)} {...err("email")} />
            <FieldError k="email" errors={errors} />
          </div>
          <div>
            <label htmlFor="v-phone" className="field-label">
              Phone <span className="font-normal text-stone">(optional)</span>
            </label>
            <input id="v-phone" type="tel" className="field" autoComplete="off" maxLength={25} value={values.phone} onChange={(e) => set("phone", e.target.value)} {...err("phone")} />
            <FieldError k="phone" errors={errors} />
          </div>
          <div>
            <label htmlFor="v-budget" className="field-label">
              Budget in USD <span className="font-normal text-stone">(optional)</span>
            </label>
            <input id="v-budget" inputMode="numeric" className="field" maxLength={12} placeholder="e.g. 1200000" value={values.budget} onChange={(e) => set("budget", e.target.value)} {...err("budgetUsd")} />
            <FieldError k="budgetUsd" errors={errors} />
          </div>
        </div>
        <div>
          <label htmlFor="v-timeline" className="field-label">
            When are you hoping to buy? <span className="font-normal text-stone">(optional)</span>
          </label>
          <select id="v-timeline" className="field" value={values.timeline} onChange={(e) => set("timeline", e.target.value as Timeline | "")} {...err("timeline")}>
            <option value="">Prefer not to say</option>
            {TIMELINES.map((t) => (
              <option key={t} value={t}>
                {TIMELINE_LABELS[t]}
              </option>
            ))}
          </select>
          <FieldError k="timeline" errors={errors} />
        </div>
        <div>
          <label htmlFor="v-prefs" className="field-label">
            City or home preferences <span className="font-normal text-stone">(optional)</span>
          </label>
          <input id="v-prefs" className="field" maxLength={300} value={values.preferences} onChange={(e) => set("preferences", e.target.value)} {...err("preferences")} />
          <FieldError k="preferences" errors={errors} />
        </div>
        <div>
          <label htmlFor="v-notes" className="field-label">
            Notes <span className="font-normal text-stone">(optional)</span>
          </label>
          <textarea id="v-notes" rows={4} className="field" maxLength={1000} value={values.notes} onChange={(e) => set("notes", e.target.value)} {...err("notes")} />
          <FieldError k="notes" errors={errors} />
        </div>
        {/* Honeypot: hidden from people and assistive technology. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="v-website">Website</label>
          <input id="v-website" tabIndex={-1} autoComplete="off" value={values.website} onChange={(e) => set("website", e.target.value)} />
        </div>
      </fieldset>

      <div>
        <label htmlFor="v-consent" className="flex cursor-pointer items-start gap-3 text-[0.95rem]">
          <input id="v-consent" type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} {...err("consent")} />
          <span>
            I understand this is a fictional demo. I am submitting sample information, and no real viewing, agent contact or transaction will result.{" "}
            <span className="text-stone">(required)</span>
          </span>
        </label>
        <FieldError k="consent" errors={errors} />
        <label htmlFor="v-marketing" className="mt-4 flex cursor-pointer items-start gap-3 text-[0.95rem]">
          <input id="v-marketing" type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={values.marketingConsent} onChange={(e) => set("marketingConsent", e.target.checked)} />
          <span>
            Also send me personalized recommendations and one follow-up reminder. I can unsubscribe at any time. <span className="text-stone">(optional)</span>
          </span>
        </label>
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center">
        <button type="submit" className="btn btn-primary" disabled={submitting} aria-disabled={submitting}>
          {submitting ? "Sending request…" : "Send demo viewing request"}
        </button>
        <p className="text-sm text-stone" aria-live="polite">
          {submitting ? "Saving your request…" : "You will receive a reference number. The request stays pending until an advisor confirms it."}
        </p>
      </div>
    </form>
  );
}
