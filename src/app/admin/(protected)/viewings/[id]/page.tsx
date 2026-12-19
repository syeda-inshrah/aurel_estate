import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailList, JobList } from "@/components/admin/Activity";
import { ViewingDecision } from "@/components/admin/LeadActions";
import { TierBadge, ViewingStatusBadge } from "@/components/admin/StatusBadge";
import { getPropertyById } from "@/data/properties";
import { UUID_RE } from "@/lib/auth/api";
import { getRepository } from "@/lib/db";
import { formatIsoDateLong, formatTimestamp, formatUsd } from "@/lib/domain/format";
import { TIME_WINDOWS, type TimeWindow } from "@/lib/domain/viewing";

export const metadata: Metadata = { title: "Viewing request" };

export default async function ViewingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const repo = getRepository();
  const v = repo.getViewing(id);
  if (!v) notFound();
  const property = getPropertyById(v.propertyId);
  const lead = v.leadId ? repo.getLead(v.leadId) : null;

  const rows: [string, React.ReactNode][] = [
    ["Home", property ? <Link href={`/properties/${property.slug}`} className="underline underline-offset-2">{property.name} ({v.propertyId})</Link> : v.propertyId],
    ["Requested date", formatIsoDateLong(v.preferredDate)],
    ["Time window", `${TIME_WINDOWS[v.timeWindow as TimeWindow] ?? v.timeWindow} (${v.timezone})`],
    ["Buyer", v.name],
    ["Email", v.email],
    ["Phone", v.phone ?? "Not given"],
    ["Budget", v.budgetUsd ? formatUsd(v.budgetUsd) : "Not given"],
    ["Preferences", v.preferences ?? "None"],
    ["Notes", v.notes ?? "None"],
    ["Lead", lead ? <Link href={`/admin/leads/${lead.id}`} className="underline underline-offset-2">{lead.reference}</Link> : "Not linked"],
    ["Received", formatTimestamp(v.createdAt)],
    ...(v.confirmedAt ? ([["Confirmed", formatTimestamp(v.confirmedAt)]] as [string, string][]) : []),
    ...(v.cancelledAt ? ([["Cancelled", formatTimestamp(v.cancelledAt)]] as [string, string][]) : []),
    ...(v.statusNote ? ([["Note to buyer", v.statusNote]] as [string, string][]) : []),
  ];

  return (
    <div>
      <Link href="/admin/viewings" className="link-quiet text-sm font-semibold text-bronze">
        All viewing requests
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-stone">Viewing request</p>
          <h1 className="text-5xl">{v.reference}</h1>
        </div>
        <div className="flex items-center gap-3">
          {lead && <TierBadge tier={lead.tier} score={lead.score} />}
          <ViewingStatusBadge status={v.status} />
        </div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <section aria-labelledby="details-title" className="lg:col-span-7">
          <h2 id="details-title" className="text-3xl">
            Request details
          </h2>
          <dl className="mt-4 divide-y divide-line border-y border-line bg-white">
            {rows.map(([k, val]) => (
              <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-3">
                <dt className="text-stone">{k}</dt>
                <dd className="break-words sm:col-span-2">{val}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="space-y-10 lg:col-span-5">
          <section aria-labelledby="decide-title" className="border border-line bg-white p-6">
            <h2 id="decide-title" className="text-3xl">
              {v.status === "pending" ? "Confirm or cancel" : "Manage"}
            </h2>
            <p className="mt-2 text-sm text-stone">
              {v.status === "pending"
                ? "Pending: the buyer has been told this is not yet an appointment."
                : v.status === "confirmed"
                  ? "Confirmed: the buyer has been sent a confirmation."
                  : "Cancelled: the buyer has been notified."}
            </p>
            <div className="mt-4">
              <ViewingDecision viewingId={v.id} status={v.status} />
            </div>
          </section>

          <section aria-labelledby="emails-title" className="border border-line bg-white p-6">
            <h2 id="emails-title" className="text-3xl">
              Emails
            </h2>
            <div className="mt-4">
              <EmailList emails={repo.emailsFor({ viewingId: v.id })} />
            </div>
          </section>

          <section aria-labelledby="auto-title" className="border border-line bg-white p-6">
            <h2 id="auto-title" className="text-3xl">
              n8n events
            </h2>
            <div className="mt-4">
              <JobList jobs={repo.jobsFor({ viewingId: v.id })} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
