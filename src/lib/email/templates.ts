import type { Property } from "@/data/properties";
import { formatIsoDateLong, formatNumber, formatUsd } from "@/lib/domain/format";
import type { Lead, ViewingRequest } from "@/lib/domain/lead";
import { describeLifestyle, type LifestyleTag } from "@/lib/domain/lifestyle";
import { TIER_LABELS, TIMELINE_LABELS } from "@/lib/domain/qualification";
import { TIME_WINDOWS, type TimeWindow } from "@/lib/domain/viewing";

/**
 * Branded Aurel Estates emails: table layout and inline styles (what email
 * clients reliably render), a plain-text alternative, and the demo disclosure
 * in every message. Every dynamic value is HTML-escaped.
 */

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const C = { forest: "#17251F", champagne: "#C5AB7C", ivory: "#F5F1E8", charcoal: "#252525", stone: "#5E5A52", line: "#E4DED1", white: "#FFFFFF" };
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "Manrope, 'Segoe UI', Helvetica, Arial, sans-serif";
const DISCLOSURE = "Aurel Estates is a fictional real estate demonstration by Axonvia. Homes, prices and images are illustrative; no real viewing, agent contact or transaction results from this email.";

export function esc(v: unknown): string {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export interface Ctx {
  appUrl: string;
  /** Present on marketing emails only. */
  unsubscribeUrl?: string;
}

function layout(ctx: Ctx, o: { preheader: string; eyebrow?: string; heading: string; body: string; cta?: { label: string; href: string } }): string {
  const cta = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 4px"><tr><td style="background:${C.forest}">
         <a href="${esc(o.cta.href)}" style="display:inline-block;padding:14px 26px;font-family:${SANS};font-size:15px;font-weight:600;color:${C.ivory};text-decoration:none">${esc(o.cta.label)}</a>
       </td></tr></table>`
    : "";
  const unsubscribe = ctx.unsubscribeUrl
    ? `<p style="margin:12px 0 0">You are receiving this because you asked for recommendations and follow-ups. <a href="${esc(ctx.unsubscribeUrl)}" style="color:${C.champagne}">Unsubscribe</a> at any time.</p>`
    : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.ivory}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory}"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px">
    <tr><td style="background:${C.forest};padding:22px 32px">
      <span style="font-family:${SERIF};font-size:24px;letter-spacing:4px;color:${C.ivory}">AUREL</span>
      <span style="font-family:${SERIF};font-size:14px;letter-spacing:5px;color:${C.champagne};padding-left:6px">ESTATES</span>
    </td></tr>
    <tr><td style="background:${C.white};padding:36px 32px 32px;border:1px solid ${C.line};border-top:0">
      ${o.eyebrow ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:13px;color:${C.stone}">${esc(o.eyebrow)}</p>` : ""}
      <h1 style="margin:0 0 18px;font-family:${SERIF};font-weight:400;font-size:34px;line-height:1.15;color:${C.forest}">${esc(o.heading)}</h1>
      <div style="font-family:${SANS};font-size:15px;line-height:1.65;color:${C.charcoal}">${o.body}</div>
      ${cta}
    </td></tr>
    <tr><td style="padding:22px 32px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.stone}">
      <p style="margin:0">${esc(DISCLOSURE)}</p>${unsubscribe}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

const p = (html: string) => `<p style="margin:0 0 14px">${html}</p>`;

function factsTable(rows: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;border-top:1px solid ${C.line}">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:14px;color:${C.stone};width:42%">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:14px;color:${C.charcoal}">${esc(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

function homeCard(ctx: Ctx, home: Property, reasons: string[] = []): string {
  const url = `${ctx.appUrl}/properties/${home.slug}`;
  const img = `${ctx.appUrl}/_next/image?url=${encodeURIComponent(home.images[0].src)}&w=640&q=75`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid ${C.line}">
    <tr><td><a href="${esc(url)}"><img src="${esc(img)}" width="536" alt="${esc(home.images[0].alt)}" style="display:block;width:100%;height:auto;border:0"></a></td></tr>
    <tr><td style="padding:16px 18px">
      <p style="margin:0;font-family:${SANS};font-size:13px;color:${C.stone}">${esc(home.city)}, ${esc(home.type)} · Demo listing ${esc(home.id)}</p>
      <p style="margin:4px 0 6px;font-family:${SERIF};font-size:24px;color:${C.forest}"><a href="${esc(url)}" style="color:${C.forest};text-decoration:none">${esc(home.name)}</a></p>
      <p style="margin:0 0 8px;font-family:${SANS};font-size:14px;color:${C.charcoal}"><strong>${esc(formatUsd(home.priceUsd))}</strong> · ${home.bedrooms} bedrooms · ${home.bathrooms} bathrooms · ${esc(formatNumber(home.areaSqft))} sq ft</p>
      ${reasons.length ? `<p style="margin:0;font-family:${SANS};font-size:13px;color:${C.stone}">${reasons.map(esc).join(" · ")}</p>` : ""}
    </td></tr></table>`;
}

const textHome = (ctx: Ctx, h: Property) => `- ${h.name}, ${h.city} (${h.type}), ${formatUsd(h.priceUsd)}, ${h.bedrooms} bd: ${ctx.appUrl}/properties/${h.slug}`;
const textFooter = (ctx: Ctx) => `\n--\n${DISCLOSURE}${ctx.unsubscribeUrl ? `\nUnsubscribe: ${ctx.unsubscribeUrl}` : ""}`;
const windowLabel = (w: string) => TIME_WINDOWS[w as TimeWindow] ?? w;
const firstName = (name: string) => name.trim().split(/\s+/)[0];

function searchSummary(lead: Lead): [string, string][] {
  const rows: [string, string][] = [];
  if (lead.city) rows.push(["Location", lead.city === "any" ? "Anywhere in Texas" : lead.city]);
  if (lead.propertyType) rows.push(["Type", lead.propertyType === "any" ? "Any type" : lead.propertyType]);
  if (lead.budgetUsd) rows.push(["Budget", `Up to ${formatUsd(lead.budgetUsd)}`]);
  if (lead.minBedrooms) rows.push(["Bedrooms", `${lead.minBedrooms}+`]);
  if (lead.timeline) rows.push(["Timeline", TIMELINE_LABELS[lead.timeline]]);
  if (lead.lifestyle.length) rows.push(["Lifestyle", describeLifestyle(lead.lifestyle as LifestyleTag[])]);
  return rows;
}

export function welcomeEmail(ctx: Ctx, lead: Lead, matches: Property[]): RenderedEmail {
  const rows = searchSummary(lead);
  const html = layout(ctx, {
    preheader: "Your search is saved. Here is what happens next.",
    eyebrow: `Reference ${lead.reference}`,
    heading: `Welcome, ${firstName(lead.name)}`,
    body:
      p("Thank you for exploring Aurel Estates. Your preferences are saved, so an advisor can pick up exactly where the concierge left off.") +
      (rows.length ? factsTable(rows) : "") +
      (matches.length ? p(`${matches.length === 1 ? "One home currently matches" : `${matches.length} homes currently match`} every preference:`) + matches.slice(0, 3).map((h) => homeCard(ctx, h)).join("") : p("None of the current homes matches every preference yet. You can widen the search with the concierge at any time.")) +
      p("When a home feels right, request a viewing. Requests stay pending until an advisor confirms the time with you."),
    cta: { label: "Continue with the concierge", href: `${ctx.appUrl}/concierge` },
  });
  const text = [`Welcome, ${firstName(lead.name)}`, "", `Your preferences are saved (reference ${lead.reference}).`, ...rows.map(([k, v]) => `${k}: ${v}`), "", ...(matches.length ? ["Matching homes:", ...matches.slice(0, 3).map((h) => textHome(ctx, h))] : ["No home matches every preference yet."]), "", `Continue: ${ctx.appUrl}/concierge`, textFooter(ctx)].join("\n");
  return { subject: "Welcome to Aurel Estates — your search is saved", html, text };
}

export function viewingAckEmail(ctx: Ctx, v: ViewingRequest, home: Property): RenderedEmail {
  const rows: [string, string][] = [["Home", `${home.name}, ${home.city}`], ["Preferred date", formatIsoDateLong(v.preferredDate)], ["Preferred time", `${windowLabel(v.timeWindow)}`], ["Reference", v.reference], ["Status", "Pending confirmation"]];
  const html = layout(ctx, {
    preheader: "Your viewing request is received and pending confirmation.",
    eyebrow: `Reference ${v.reference}`,
    heading: "Your viewing request is received",
    body:
      p(`Thank you, ${esc(firstName(v.name))}. We have your request to view <strong>${esc(home.name)}</strong>.`) +
      factsTable(rows) +
      p(`<strong>This is not yet a confirmed appointment.</strong> An advisor will review the time you asked for and send a separate confirmation email once it is agreed.`) +
      homeCard(ctx, home),
    cta: { label: "View the home", href: `${ctx.appUrl}/properties/${home.slug}` },
  });
  const text = ["Your viewing request is received", "", ...rows.map(([k, val]) => `${k}: ${val}`), "", "This is not yet a confirmed appointment. You will receive a separate confirmation once an advisor agrees the time.", textFooter(ctx)].join("\n");
  return { subject: `Viewing request received — ${home.name} (pending confirmation)`, html, text };
}

export function viewingConfirmedEmail(ctx: Ctx, v: ViewingRequest, home: Property): RenderedEmail {
  const rows: [string, string][] = [["Home", `${home.name}, ${home.city}`], ["Date", formatIsoDateLong(v.preferredDate)], ["Time", windowLabel(v.timeWindow)], ["Reference", v.reference]];
  const html = layout(ctx, {
    preheader: `Your viewing of ${home.name} is confirmed.`,
    eyebrow: `Reference ${v.reference}`,
    heading: "Your viewing is confirmed",
    body:
      p(`Good news, ${esc(firstName(v.name))}. Your viewing of <strong>${esc(home.name)}</strong> is confirmed.`) +
      factsTable(rows) +
      (v.statusNote ? p(`A note from your advisor: <em>${esc(v.statusNote)}</em>`) : "") +
      p("If your plans change, simply reply to this email.") +
      homeCard(ctx, home),
    cta: { label: "Review the home", href: `${ctx.appUrl}/properties/${home.slug}` },
  });
  const text = ["Your viewing is confirmed", "", ...rows.map(([k, val]) => `${k}: ${val}`), ...(v.statusNote ? ["", `Advisor note: ${v.statusNote}`] : []), textFooter(ctx)].join("\n");
  return { subject: `Confirmed — your viewing of ${home.name}`, html, text };
}

export function viewingCancelledEmail(ctx: Ctx, v: ViewingRequest, home: Property): RenderedEmail {
  const html = layout(ctx, {
    preheader: `Your viewing request for ${home.name} has been cancelled.`,
    eyebrow: `Reference ${v.reference}`,
    heading: "Your viewing request is cancelled",
    body:
      p(`${esc(firstName(v.name))}, your request to view <strong>${esc(home.name)}</strong> on ${esc(formatIsoDateLong(v.preferredDate))} has been cancelled.`) +
      (v.statusNote ? p(`A note from your advisor: <em>${esc(v.statusNote)}</em>`) : "") +
      p("You are welcome to request another time, or ask the concierge for similar homes."),
    cta: { label: "Request another time", href: `${ctx.appUrl}/viewing?property=${home.id}` },
  });
  const text = ["Your viewing request is cancelled", "", `${home.name}, ${formatIsoDateLong(v.preferredDate)} (${v.reference})`, ...(v.statusNote ? [`Advisor note: ${v.statusNote}`] : []), `Request another time: ${ctx.appUrl}/viewing?property=${home.id}`, textFooter(ctx)].join("\n");
  return { subject: `Cancelled — viewing request for ${home.name}`, html, text };
}

export function recommendationsEmail(ctx: Ctx, lead: Lead, picks: { home: Property; reasons: string[] }[]): RenderedEmail {
  const html = layout(ctx, {
    preheader: "Homes chosen for the preferences you shared.",
    heading: `Homes chosen for you, ${firstName(lead.name)}`,
    body:
      p("Based on the preferences you shared with the concierge, these homes are worth a closer look. Each one meets every requirement you set.") +
      picks.map((x) => homeCard(ctx, x.home, x.reasons)).join(""),
    cta: { label: "Request a viewing", href: `${ctx.appUrl}/viewing?property=${picks[0]?.home.id ?? ""}` },
  });
  const text = [`Homes chosen for you, ${firstName(lead.name)}`, "", ...picks.map((x) => textHome(ctx, x.home)), textFooter(ctx)].join("\n");
  return { subject: `${picks.length === 1 ? "A home" : `${picks.length} homes`} chosen for your search`, html, text };
}

export function followUpEmail(ctx: Ctx, lead: Lead, picks: Property[]): RenderedEmail {
  const html = layout(ctx, {
    preheader: "Still looking? Your saved search is waiting.",
    heading: "Still thinking it over?",
    body:
      p(`Hello ${esc(firstName(lead.name))}, a few days ago you saved a search with the Aurel Estates concierge. If you would like to see a home in person, an advisor can arrange a time.`) +
      picks.slice(0, 2).map((h) => homeCard(ctx, h)).join("") +
      p("No reply is needed if your plans have changed."),
    cta: { label: "Request a viewing", href: `${ctx.appUrl}/viewing${picks[0] ? `?property=${picks[0].id}` : ""}` },
  });
  const text = ["Still thinking it over?", "", "Your saved search is waiting. An advisor can arrange a viewing.", ...picks.slice(0, 2).map((h) => textHome(ctx, h)), textFooter(ctx)].join("\n");
  return { subject: "Your saved home search — Aurel Estates", html, text };
}

export function adminViewingRequestEmail(ctx: Ctx, v: ViewingRequest, home: Property, lead: Lead | null): RenderedEmail {
  const rows: [string, string][] = [
    ["Home", `${home.name} (${home.id})`],
    ["Requested", `${formatIsoDateLong(v.preferredDate)}, ${windowLabel(v.timeWindow)}`],
    ["Buyer", v.name],
    ["Lead qualification", lead ? `${TIER_LABELS[lead.tier]} (score ${lead.score})` : "Not linked"],
    ["Reference", v.reference],
  ];
  const href = `${ctx.appUrl}/admin/viewings/${v.id}`;
  const html = layout(ctx, {
    preheader: `New viewing request for ${home.name}`,
    eyebrow: "Internal notification",
    heading: "New viewing request",
    body: factsTable(rows) + p("The request is pending. Confirm or cancel it from the dashboard; the buyer is emailed automatically either way."),
    cta: { label: "Open in dashboard", href },
  });
  const text = ["New viewing request", "", ...rows.map(([k, val]) => `${k}: ${val}`), "", `Dashboard: ${href}`, textFooter(ctx)].join("\n");
  return { subject: `[Aurel demo] New viewing request — ${home.name} (${lead ? TIER_LABELS[lead.tier] : "lead"})`, html, text };
}
