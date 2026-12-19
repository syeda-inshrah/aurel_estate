import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailList, JobList } from "@/components/admin/Activity";
import { StatusControl } from "@/components/admin/LeadActions";
import { LeadStatusBadge, TierBadge, ViewingStatusBadge } from "@/components/admin/StatusBadge";
import { getPropertyById } from "@/data/properties";
import { UUID_RE } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { formatIsoDateLong, formatTimestamp, formatUsd } from "@/lib/domain/format";
import { LEAD_SOURCE_LABELS } from "@/lib/domain/lead";
import { LIFESTYLE_CHIPS, type LifestyleTag } from "@/lib/domain/lifestyle";
import { TIMELINE_LABELS } from "@/lib/domain/qualification";
import { recommendationsFor } from "@/lib/leads/service";

export const metadata: Metadata = { title: "Lead" };

export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const repo = getRepository();
  const lead = repo.getLead(id);
  if (!lead) notFound();
  const viewings = repo.listViewings({ leadId: id });
  const emails = repo.emailsFor({ leadId: id });
  const jobs = repo.jobsFor({ leadId: id });
  const picks = recommendationsFor(lead);

  const rows: [string, React.ReactNode][] = [
    ["Email", lead.email],
    ["Phone", lead.phone ?? "Not given"],
    ["Location", lead.city ? (lead.city === "any" ? "Anywhere in Texas" : lead.city) : "Not stated"],
    ["Property type", lead.propertyType ? (lead.propertyType === "any" ? "Any type" : lead.propertyType) : "Not stated"],
    ["Budget", lead.budgetUsd ? `Up to ${formatUsd(lead.budgetUsd)}` : "Not stated"],
    ["Bedrooms", lead.minBedrooms ? `${lead.minBedrooms}+` : "Not stated"],
    ["Buying timeline", lead.timeline ? TIMELINE_LABELS[lead.timeline] : "Not stated"],
    ["Lifestyle", lead.lifestyle.length ? (lead.lifestyle as LifestyleTag[]).map((t) => LIFESTYLE_CHIPS[t]).join(", ") : "None stated"],
    ["Homes of interest", lead.interestedPropertyIds.length ? lead.interestedPropertyIds.map((p) => getPropertyById(p)?.name ?? p).join(", ") : "None yet"],
    ["Source", LEAD_SOURCE_LABELS[lead.source]],
    ["Contact consent", formatTimestamp(lead.contactConsentAt)],
    [
      "Follow-up emails",
      lead.unsubscribedAt
        ? `Unsubscribed ${formatTimestamp(lead.unsubscribedAt)}`
        : lead.marketingConsent
          ? `Opted in ${lead.marketingConsentAt ? formatTimestamp(lead.marketingConsentAt) : ""}`
          : "Not opted in",
    ],
    ["Follow-up reminder", lead.followUpSentAt ? `Queued ${formatTimestamp(lead.followUpSentAt)}` : "Not sent"],
    ["Received", formatTimestamp(lead.createdAt)],
  ];

  return (
    <div>
      <Link href="/admin/leads" className="link-quiet text-sm font-semibold text-bronze">
        All leads
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-stone">Lead {lead.reference}</p>
          <h1 className="text-5xl">{lead.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <TierBadge tier={lead.tier} score={lead.score} />
          <LeadStatusBadge status={lead.status} />
        </div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-7">
          <section aria-labelledby="profile-title">
            <h2 id="profile-title" className="text-3xl">
              Buyer profile
            </h2>
            <dl className="mt-4 divide-y divide-line border-y border-line bg-white">
              {rows.map(([k, v]) => (
                <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-3">
                  <dt className="text-stone">{k}</dt>
                  <dd className="break-words sm:col-span-2">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="viewings-title">
            <h2 id="viewings-title" className="text-3xl">
              Viewing requests
            </h2>
            {viewings.length === 0 ? (
              <p className="mt-3 text-stone">No viewing requested yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line bg-white">
                {viewings.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <Link href={`/admin/viewings/${v.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                      {getPropertyById(v.propertyId)?.name} · {formatIsoDateLong(v.preferredDate)}
                    </Link>
                    <ViewingStatusBadge status={v.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="matches-title">
            <h2 id="matches-title" className="text-3xl">
              Matching homes
            </h2>
            <p className="mt-2 text-sm text-stone">Listings meeting every stated preference, best lifestyle fit first.</p>
            {picks.length === 0 ? (
              <p className="mt-3 text-stone">No listing meets every stated preference.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line bg-white">
                {picks.map((m) => (
                  <li key={m.property.id} className="px-5 py-3">
                    <Link href={`/properties/${m.property.slug}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                      {m.property.name}
                    </Link>{" "}
                    <span className="text-stone">
                      {m.property.city}, {formatUsd(m.property.priceUsd)}
                    </span>
                    {m.reasons.length > 0 && <span className="block text-sm text-stone">{m.reasons.join(" · ")}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-10 lg:col-span-5">
          <section aria-labelledby="manage-title" className="border border-line bg-white p-6">
            <h2 id="manage-title" className="text-3xl">
              Manage
            </h2>
            <div className="mt-4">
              <StatusControl leadId={lead.id} status={lead.status} />
            </div>
          </section>

          <section aria-labelledby="score-title" className="border border-line bg-white p-6">
            <h2 id="score-title" className="text-3xl">
              Why {lead.tier === "hot" ? "Hot" : lead.tier === "warm" ? "Warm" : "Cold"}
            </h2>
            <ul className="mt-4 divide-y divide-line border-y border-line text-[0.95rem]">
              {lead.scoreReasons.map((r) => (
                <li key={r.label} className="flex justify-between gap-4 py-2">
                  <span>{r.label}</span>
                  <span className="font-semibold text-forest">+{r.points}</span>
                </li>
              ))}
              <li className="flex justify-between gap-4 py-2 font-semibold">
                <span>Score</span>
                <span>{lead.score}</span>
              </li>
            </ul>
            <p className="mt-3 text-sm text-stone">Scored on intent and fit only. Never on personal or protected characteristics.</p>
          </section>

          <section aria-labelledby="emails-title" className="border border-line bg-white p-6">
            <h2 id="emails-title" className="text-3xl">
              Emails
            </h2>
            <div className="mt-4">
              <EmailList emails={emails} />
            </div>
          </section>

          <section aria-labelledby="auto-title" className="border border-line bg-white p-6">
            <h2 id="auto-title" className="text-3xl">
              n8n events
            </h2>
            <div className="mt-4">
              <JobList jobs={jobs} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
