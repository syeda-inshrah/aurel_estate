"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ConciergeResponse, Profile, QuickReply, RecommendationCard } from "@/lib/concierge/engine";
import type { Preferences } from "@/lib/concierge/matcher";
import type { AskField } from "@/lib/concierge/parser";
import { formatNumber, formatUsd } from "@/lib/domain/format";
import { leadCaptureSchema } from "@/lib/domain/lead-capture";
import { BrandLogo } from "./BrandLogo";

type Entry =
  | { id: number; role: "user"; text: string; private?: boolean }
  | { id: number; role: "advisor"; data: ConciergeResponse }
  | { id: number; role: "note"; text: string; tone?: "error" | "success" };

type NewEntry = Entry extends infer E ? (E extends Entry ? Omit<E, "id"> : never) : never;

interface Stored {
  entries: Entry[];
  prefs: Preferences;
  profile: Profile;
  savedReference?: string;
}

type CaptureStep = "name" | "email" | "phone" | "consent";
interface Contact {
  name: string;
  email: string;
  phone: string;
}

const STORAGE_KEY = "aurel-concierge-v2";
const MAX_LEN = 280;

const CAPTURE_PROMPTS: Record<CaptureStep, string> = {
  name: "May I have your name? A demo name is perfectly fine.",
  email: "Thank you. Which email address should an advisor use?",
  phone: "A phone number is optional. Add one if you'd like a call, or skip this step.",
  consent: "Last step: please confirm how we may use your details.",
};

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
}

function viewingHref(card: RecommendationCard, prefs: Preferences) {
  const sp = new URLSearchParams({ property: card.id, from: "concierge" });
  if (prefs.maxBudget) sp.set("budget", String(prefs.maxBudget));
  return `/viewing?${sp}`;
}

function ResultCard({ card, prefs }: { card: RecommendationCard; prefs: Preferences }) {
  return (
    <li className="grid gap-4 border border-line bg-ivory p-4 sm:grid-cols-[11rem_1fr] sm:p-5">
      <Link href={`/properties/${card.slug}`} tabIndex={-1} aria-hidden="true" className="relative aspect-[4/3] self-start overflow-hidden bg-ivory-deep">
        <Image src={card.image.src} alt="" fill sizes="(min-width: 640px) 176px, 90vw" className="object-cover" />
      </Link>
      <div>
        <p className="text-sm text-stone">
          {card.city}, {card.type}. Demo listing {card.id}
        </p>
        <h3 className="mt-1 text-[1.75rem]">
          <Link href={`/properties/${card.slug}`} className="link-quiet">
            {card.name}
          </Link>
        </h3>
        <p className="mt-1 font-semibold text-forest">
          {formatUsd(card.priceUsd)}
          <span className="font-normal text-stone">
            {" "}
            with {card.bedrooms} bedrooms, {card.bathrooms} bathrooms, {formatNumber(card.areaSqft)} sq ft
          </span>
        </p>
        <h4 className="mt-3 text-sm font-semibold">Why it matches</h4>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[0.95rem] text-stone marker:text-bronze">
          {card.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Link href={viewingHref(card, prefs)} className="btn btn-primary min-h-11 px-5 text-sm">
            Request a Demo Viewing
          </Link>
          <Link href={`/properties/${card.slug}`} className="btn btn-outline min-h-11 px-5 text-sm">
            View the home
          </Link>
        </div>
      </div>
    </li>
  );
}

function ChoiceButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="min-h-11 border border-forest/70 px-4 text-left text-[0.95rem] text-forest transition-colors hover:bg-forest hover:text-ivory disabled:opacity-50"
    >
      {children}
    </button>
  );
}

export function ConciergeChat({ opening }: { opening: ConciergeResponse }) {
  // The opening question is rendered on the server, so nothing shifts on load.
  const [entries, setEntries] = useState<Entry[]>([{ id: 0, role: "advisor", data: opening }]);
  const [prefs, setPrefs] = useState<Preferences>({});
  const [profile, setProfile] = useState<Profile>({});
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<Record<string, unknown> | null>(null);
  const [capture, setCapture] = useState<CaptureStep | null>(null);
  const [contact, setContact] = useState<Contact>({ name: "", email: "", phone: "" });
  const [consent, setConsent] = useState({ contact: false, marketing: false });
  const [savedReference, setSavedReference] = useState<string | undefined>();
  const [fieldError, setFieldError] = useState<string | null>(null);
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);
  const captureKey = useRef<string>("");

  const latestAdvisor = [...entries].reverse().find((e) => e.role === "advisor") as Extract<Entry, { role: "advisor" }> | undefined;
  const mode = latestAdvisor?.data.mode ?? "rule";
  const shownHomes = entries.flatMap((e) => (e.role === "advisor" && e.data.results ? e.data.results.map((r) => r.id) : []));

  const push = (e: NewEntry) => setEntries((list) => [...list, { ...e, id: nextId.current++ } as Entry]);

  const call = useCallback(async (body: Record<string, unknown>) => {
    setLoading(true);
    setError(null);
    setLastRequest(body);
    try {
      const res = await fetch("/api/concierge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as (ConciergeResponse & { error?: string }) | null;
      if (!res.ok || !data || data.error) throw new Error(data?.error ?? "The concierge could not respond.");
      setPrefs(data.prefs);
      setProfile(data.profile);
      setEntries((e) => [...e, { id: nextId.current++, role: "advisor", data }]);
    } catch (e) {
      setError((e as Error).message || "The concierge could not respond.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Restore this tab's conversation, or start a new one.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const s = JSON.parse(saved) as Stored;
        if (Array.isArray(s.entries) && s.entries.length) {
          // sessionStorage exists only in the browser, so restoring must happen after mount.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setEntries(s.entries);
          setPrefs(s.prefs ?? {});
          setProfile(s.profile ?? {});
          setSavedReference(s.savedReference);
          nextId.current = Math.max(...s.entries.map((x) => x.id)) + 1;
        }
      }
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  useEffect(() => {
    // Contact details typed during capture are never written to storage.
    const safe = entries.slice(-40).map((e) => (e.role === "user" && e.private ? { ...e, text: "(details shared)" } : e));
    if (entries.length > 1) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ entries: safe, prefs, profile, savedReference } satisfies Stored));
    logRef.current?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [entries, prefs, profile, savedReference]);

  const choose = (field: AskField, q: QuickReply) => {
    push({ role: "user", text: q.label });
    const nextProfile = q.set.profile?.lifestyle && profile.lifestyle?.length && field === "lifestyle" && q.set.profile.lifestyle.length
      ? { ...profile, lifestyle: [...new Set([...profile.lifestyle, ...q.set.profile.lifestyle])] }
      : { ...profile, ...q.set.profile };
    void call({ prefs: { ...prefs, ...q.set.prefs }, profile: nextProfile, answered: field });
  };

  const widen = (label: string, next: Preferences) => {
    push({ role: "user", text: label });
    // Widening is a request to see homes now, so the optional lifestyle question is not asked here.
    void call({ prefs: next, profile: { ...profile, lifestyle: profile.lifestyle ?? [] }, answered: "city" });
  };

  // -- conversational contact capture (handled in the page; never sent to /api/concierge) --
  const startCapture = () => {
    if (savedReference) {
      push({ role: "note", text: `Your search is already saved under reference ${savedReference}. To update it, share your details again with the same email.` });
    }
    captureKey.current = newKey();
    setConsent({ contact: false, marketing: false });
    setFieldError(null);
    setCapture("name");
    push({ role: "note", text: CAPTURE_PROMPTS.name });
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const cancelCapture = () => {
    setCapture(null);
    setFieldError(null);
    setContact({ name: "", email: "", phone: "" });
    push({ role: "note", text: "No problem. Nothing was saved." });
  };

  const captureAnswer = (raw: string) => {
    const shape = leadCaptureSchema.shape;
    const v = raw.trim();
    const step = capture!;
    const check = step === "name" ? shape.name.safeParse(v) : step === "email" ? shape.email.safeParse(v) : shape.phone.safeParse(v);
    if (!check.success) {
      setFieldError(check.error.issues[0]?.message ?? "Please check that.");
      return;
    }
    setFieldError(null);
    setText("");
    push({ role: "user", text: step === "phone" && !v ? "Skip" : v, private: true });
    setContact((c) => ({ ...c, [step]: v }));
    const next: CaptureStep = step === "name" ? "email" : step === "email" ? "phone" : "consent";
    setCapture(next);
    push({ role: "note", text: CAPTURE_PROMPTS[next] });
  };

  const submitCapture = async () => {
    if (!consent.contact) {
      setFieldError("Please agree so we can save your details.");
      return;
    }
    setLoading(true);
    setFieldError(null);
    const body = {
      submissionKey: captureKey.current,
      name: contact.name,
      email: contact.email,
      phone: contact.phone || undefined,
      prefs,
      timeline: profile.timeline && profile.timeline !== "skip" ? profile.timeline : undefined,
      lifestyle: profile.lifestyle ?? [],
      interestedPropertyIds: [...new Set(shownHomes)].slice(0, 6),
      consent: true,
      marketingConsent: consent.marketing,
    };
    try {
      const res = await fetch("/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json().catch(() => null)) as { reference?: string; returning?: boolean; emailDelivery?: string; error?: string; fieldErrors?: Record<string, string> } | null;
      if (!res.ok || !data?.reference) {
        const first = data?.fieldErrors ? Object.values(data.fieldErrors)[0] : undefined;
        throw new Error(first ?? data?.error ?? "Your details could not be saved. Please try again.");
      }
      setSavedReference(data.reference);
      setCapture(null);
      setContact({ name: "", email: "", phone: "" });
      const first = contact.name.split(/\s+/)[0];
      const mail =
        data.emailDelivery === "mock"
          ? "In this demo, confirmation emails go to a local mock outbox the site owner can review, not to your inbox."
          : "A confirmation email is on its way.";
      push({
        role: "note",
        tone: "success",
        text: `Thank you, ${first}. ${data.returning ? "Your saved search is updated" : "Your search is saved"} under reference ${data.reference}. ${mail}${consent.marketing ? " You opted in to recommendations and follow-ups; every email has an unsubscribe link." : ""}`,
      });
    } catch (e) {
      setFieldError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (capture && capture !== "consent") return captureAnswer(text);
    const msg = text.trim();
    if (!msg) return;
    push({ role: "user", text: msg });
    setText("");
    void call({ prefs, profile, message: msg, expecting: latestAdvisor?.data.question?.field });
  };

  const restart = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    nextId.current = 1;
    setEntries([{ id: 0, role: "advisor", data: opening }]);
    setPrefs({});
    setProfile({});
    setCapture(null);
    setSavedReference(undefined);
    setError(null);
    setFieldError(null);
    inputRef.current?.focus();
  };

  const capturing = capture !== null;
  const inputLabel = capture === "name" ? "Your name" : capture === "email" ? "Your email address" : capture === "phone" ? "Phone number (optional)" : "Or describe what you are looking for";

  return (
    <section aria-label="Property concierge conversation" className="flex flex-col border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <p className="flex items-center gap-2 text-sm font-semibold text-forest">
          <span className={`inline-block h-2 w-2 rounded-full ${mode === "ai" ? "bg-bronze" : "bg-forest"}`} aria-hidden="true" />
          {mode === "ai" ? "AI-assisted concierge (Groq) — matching stays rule-based" : "Guided concierge — rule-based demo"}
        </p>
        <button type="button" onClick={restart} className="link-quiet text-sm font-semibold text-bronze" disabled={loading}>
          Start over
        </button>
      </div>

      <div ref={logRef} role="log" aria-live="polite" aria-relevant="additions" className="max-h-[68vh] min-h-[22rem] space-y-6 overflow-y-auto px-5 py-6 sm:px-7">
        {entries.map((entry) => {
          if (entry.role === "user") {
            return (
              <div key={entry.id} className="fade-in flex justify-end">
                <p className="max-w-[85%] bg-forest px-4 py-2.5 text-ivory">
                  <span className="sr-only">You said: </span>
                  {entry.text}
                </p>
              </div>
            );
          }
          if (entry.role === "note") {
            return (
              <div key={entry.id} className="fade-in flex gap-3">
                <span className="mt-1 shrink-0">
                  <BrandLogo variant="mark" height={24} decorative />
                </span>
                <p className={`text-[1.05rem] ${entry.tone === "success" ? "border-l-2 border-forest pl-3" : ""}`}>
                  <span className="sr-only">Concierge: </span>
                  {entry.text}
                </p>
              </div>
            );
          }
          const d = entry.data;
          const isLatest = entry.id === latestAdvisor?.id && !capturing;
          return (
            <div key={entry.id} className="fade-in flex gap-3">
              <span className="mt-1 shrink-0">
                <BrandLogo variant="mark" height={24} decorative />
              </span>
              <div className="min-w-0 flex-1">
                <p className="sr-only">Concierge: </p>
                {d.notice && <p className="mb-2 border-l-2 border-bronze pl-3 text-sm text-stone">{d.notice}</p>}
                {d.results ? (
                  <>
                    <p className="text-[1.05rem]">{d.reply.split(d.question?.prompt ?? "\u0000")[0]}</p>
                    <ul className="mt-4 space-y-4" aria-label="Recommended homes">
                      {d.results.map((c) => (
                        <ResultCard key={c.id} card={c} prefs={d.prefs} />
                      ))}
                    </ul>
                    {d.question && <p className="mt-5 text-[1.05rem]">{d.question.prompt}</p>}
                  </>
                ) : (
                  <p className="text-[1.05rem]">{d.reply}</p>
                )}
                {isLatest && d.question && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested answers">
                    {d.question.quickReplies.map((q) => (
                      <ChoiceButton key={q.label} disabled={loading} onClick={() => choose(d.question!.field, q)}>
                        {q.label}
                      </ChoiceButton>
                    ))}
                  </div>
                )}
                {isLatest && d.relaxations && (
                  <div className="mt-3 flex flex-col items-start gap-2" role="group" aria-label="Ways to widen the search">
                    {d.relaxations.map((r) => (
                      <ChoiceButton key={r.label} disabled={loading} onClick={() => widen(r.label, r.prefs)}>
                        {r.label}
                      </ChoiceButton>
                    ))}
                    <button type="button" onClick={restart} disabled={loading} className="min-h-11 px-1 text-[0.95rem] font-semibold text-bronze underline-offset-4 hover:underline">
                      Start over with new preferences
                    </button>
                  </div>
                )}
                {isLatest && d.offerCapture && !savedReference && (
                  <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Save your search">
                    <button type="button" onClick={startCapture} disabled={loading} className="btn btn-primary min-h-11 px-5 text-sm">
                      Save my search for an advisor
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {capture === "consent" && (
          <fieldset className="fade-in ml-9 space-y-3 border border-line bg-ivory p-4">
            <legend className="sr-only">Consent</legend>
            <label className="flex gap-3 text-[0.95rem]">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={consent.contact} onChange={(e) => setConsent((c) => ({ ...c, contact: e.target.checked }))} />
              <span>
                <strong>Required.</strong> Aurel Estates (a fictional demo) may store my details and preferences, and email me about this search. Details are stored only in this
                demo&rsquo;s database.
              </span>
            </label>
            <label className="flex gap-3 text-[0.95rem]">
              <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={consent.marketing} onChange={(e) => setConsent((c) => ({ ...c, marketing: e.target.checked }))} />
              <span>
                <strong>Optional.</strong> Send me personalized recommendations and one follow-up reminder. I can unsubscribe at any time.
              </span>
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="btn btn-primary min-h-11 text-sm" onClick={submitCapture} disabled={loading}>
                {loading ? "Saving…" : "Save my details"}
              </button>
              <button type="button" className="btn btn-outline min-h-11 text-sm" onClick={cancelCapture} disabled={loading}>
                Cancel
              </button>
            </div>
          </fieldset>
        )}

        {loading && !capturing && (
          <p role="status" className="flex items-center gap-3 text-stone">
            <span className="animate-pulse">
              <BrandLogo variant="mark" height={24} decorative />
            </span>
            Looking through the six demo homes…
          </p>
        )}
        {error && (
          <div role="alert" className="border-l-2 border-error pl-3">
            <p className="font-medium text-error">{error}</p>
            {lastRequest && (
              <button type="button" onClick={() => void call(lastRequest)} className="mt-2 text-sm font-semibold text-bronze underline underline-offset-4">
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      <form onSubmit={submitText} className="border-t border-line p-4 sm:p-5" noValidate>
        <label htmlFor="concierge-input" className="field-label">
          {inputLabel}
        </label>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id="concierge-input"
            className="field"
            value={text}
            maxLength={capture === "email" ? 254 : capture === "name" ? 80 : capture === "phone" ? 25 : MAX_LEN}
            onChange={(e) => setText(e.target.value)}
            placeholder={capturing ? undefined : "For example: Austin, up to $1.2M, 3 bedrooms, a pool, buying in 2 months"}
            type={capture === "email" ? "email" : capture === "phone" ? "tel" : "text"}
            autoComplete={capture === "name" ? "name" : capture === "email" ? "email" : capture === "phone" ? "tel" : "off"}
            disabled={capture === "consent"}
            aria-describedby="concierge-hint"
            aria-invalid={fieldError ? true : undefined}
          />
          <button type="submit" className="btn btn-primary shrink-0" disabled={loading || capture === "consent" || (!capturing && !text.trim())}>
            {capture === "phone" && !text.trim() ? "Skip" : capturing ? "Next" : "Send"}
          </button>
        </div>
        {fieldError && (
          <p role="alert" className="field-error">
            {fieldError}
          </p>
        )}
        <p id="concierge-hint" className="field-hint">
          {capturing ? (
            <>
              Shared only with this demo&rsquo;s database, never with the AI.{" "}
              {capture !== "consent" && (
                <button type="button" onClick={cancelCapture} className="font-semibold text-bronze underline underline-offset-4">
                  Cancel
                </button>
              )}
            </>
          ) : (
            <>Describe your search in your own words: city, budget, bedrooms, type, lifestyle and timing. Please don&rsquo;t include personal details here. {text.length}/{MAX_LEN}</>
          )}
        </p>
      </form>
    </section>
  );
}
