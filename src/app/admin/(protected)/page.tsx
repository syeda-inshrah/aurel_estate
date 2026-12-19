import type { Metadata } from "next";
import Link from "next/link";
import { RetryAllFailed } from "@/components/admin/AutomationActions";
import { EmailStateBadge, JobStateBadge, TierBadge, ViewingStatusBadge } from "@/components/admin/StatusBadge";
import { ModeBanner, PageHeader, Section, StatTiles, tableWrap, td, th } from "@/components/admin/ui";
import { getPropertyById } from "@/data/properties";
import { describeAutomation } from "@/lib/automation/describe";
import { getRepository } from "@/lib/db";
import { formatIsoDateLong, formatTimestamp } from "@/lib/domain/format";
import { EMAIL_TEMPLATE_LABELS, LEAD_SOURCE_LABELS } from "@/lib/domain/lead";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverview() {
  const repo = getRepository();
  const st = repo.stats();
  const n = (o: Record<string, number>, k: string) => o[k] ?? 0;
  const failedJobs = [...repo.listJobs({ state: "failed", limit: 10 }), ...repo.listJobs({ state: "unknown", limit: 10 })];
  const failedEmails = [...repo.listEmails({ state: "failed", limit: 10 }), ...repo.listEmails({ state: "unknown", limit: 10 })];
  const failures = failedJobs.length + failedEmails.length;
  const recentLeads = repo.listLeads().slice(0, 5);
  const recentViewings = repo.listViewings().slice(0, 5);
  const delivered = n(st.emails.byState, "sent") + n(st.emails.byState, "mocked") + n(st.emails.byState, "previewed");

  return (
    <div>
      <PageHeader title="Overview" intro="Live figures from the demo database. Nothing here is hardcoded." />

      {failures > 0 && (
        <div role="alert" className="mt-8 border border-error bg-white p-5">
          <p className="font-semibold text-error">
            {failures} automation {failures === 1 ? "step needs" : "steps need"} attention
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {failedJobs.slice(0, 3).map((j) => (
              <li key={j.id}>
                n8n event <strong>{j.eventType}</strong>: {j.lastErrorSafe ?? j.state}
              </li>
            ))}
            {failedEmails.slice(0, 3).map((e) => (
              <li key={e.id}>
                Email <strong>{EMAIL_TEMPLATE_LABELS[e.template]}</strong>: {e.lastErrorSafe ?? e.state}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-stone">Leads and viewing requests are stored safely either way; only the automated step is affected.</p>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <RetryAllFailed />
            <Link href="/admin/automation?state=failed" className="btn btn-outline min-h-11 text-sm">
              Open automation history
            </Link>
          </div>
        </div>
      )}

      <Section id="leads-title" title="Leads" actions={<Link href="/admin/leads" className="link-quiet text-sm font-semibold text-bronze">All leads</Link>}>
        <StatTiles
          label="Lead qualification"
          tiles={[
            { label: "Total leads", value: st.leads.total, href: "/admin/leads" },
            { label: "Hot", value: n(st.leads.byTier, "hot"), href: "/admin/leads?tier=hot" },
            { label: "Warm", value: n(st.leads.byTier, "warm"), href: "/admin/leads?tier=warm" },
            { label: "Cold", value: n(st.leads.byTier, "cold"), href: "/admin/leads?tier=cold" },
            { label: "New, not yet reviewed", value: n(st.leads.byStatus, "new"), href: "/admin/leads?status=new" },
          ]}
        />
      </Section>

      <Section id="viewings-title" title="Viewing requests" actions={<Link href="/admin/viewings" className="link-quiet text-sm font-semibold text-bronze">All requests</Link>}>
        <StatTiles
          label="Viewing requests"
          tiles={[
            { label: "Total requests", value: st.viewings.total, href: "/admin/viewings" },
            { label: "Pending confirmation", value: n(st.viewings.byStatus, "pending"), href: "/admin/viewings?status=pending" },
            { label: "Confirmed", value: n(st.viewings.byStatus, "confirmed"), href: "/admin/viewings?status=confirmed" },
            { label: "Cancelled", value: n(st.viewings.byStatus, "cancelled"), href: "/admin/viewings?status=cancelled" },
          ]}
        />
      </Section>

      <Section id="delivery-title" title="Email and automation">
        <StatTiles
          label="Email and automation delivery"
          tiles={[
            { label: "Emails delivered or mocked", value: delivered, href: "/admin/emails" },
            { label: "Emails skipped or blocked", value: n(st.emails.byState, "skipped") + n(st.emails.byState, "blocked"), href: "/admin/emails" },
            { label: "n8n events delivered", value: n(st.jobs.byState, "delivered") + n(st.jobs.byState, "duplicate"), href: "/admin/automation" },
            { label: "n8n events simulated", value: n(st.jobs.byState, "simulated"), href: "/admin/automation?state=simulated" },
            { label: "Failed or unknown", value: failures, href: "/admin/automation?state=failed", tone: "alert" },
          ]}
        />
        <div className="mt-4">
          <ModeBanner lines={describeAutomation()} />
        </div>
      </Section>

      <div className="grid gap-x-10 lg:grid-cols-2">
        <Section id="recent-leads" title="Recent leads">
          {recentLeads.length === 0 ? (
            <p className="text-stone">No leads yet. They arrive from the concierge and the viewing form.</p>
          ) : (
            <div className={tableWrap}>
              <table className="w-full text-left text-[0.95rem]">
                <caption className="sr-only">Five most recent leads</caption>
                <thead className="border-b border-line text-sm text-stone">
                  <tr>
                    <th scope="col" className={th}>Lead</th>
                    <th scope="col" className={th}>Qualification</th>
                    <th scope="col" className={th}>Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentLeads.map((l) => (
                    <tr key={l.id}>
                      <th scope="row" className={`${td} font-normal`}>
                        <Link href={`/admin/leads/${l.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                          {l.name}
                        </Link>
                        <span className="block text-sm text-stone">{LEAD_SOURCE_LABELS[l.source]}</span>
                      </th>
                      <td className={td}>
                        <TierBadge tier={l.tier} score={l.score} />
                      </td>
                      <td className={`${td} text-sm text-stone`}>{formatTimestamp(l.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section id="recent-viewings" title="Recent viewing requests">
          {recentViewings.length === 0 ? (
            <p className="text-stone">No viewing requests yet.</p>
          ) : (
            <div className={tableWrap}>
              <table className="w-full text-left text-[0.95rem]">
                <caption className="sr-only">Five most recent viewing requests</caption>
                <thead className="border-b border-line text-sm text-stone">
                  <tr>
                    <th scope="col" className={th}>Request</th>
                    <th scope="col" className={th}>Requested for</th>
                    <th scope="col" className={th}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {recentViewings.map((v) => (
                    <tr key={v.id}>
                      <th scope="row" className={`${td} font-normal`}>
                        <Link href={`/admin/viewings/${v.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                          {getPropertyById(v.propertyId)?.name ?? v.propertyId}
                        </Link>
                        <span className="block text-sm text-stone">{v.name}</span>
                      </th>
                      <td className={`${td} text-sm`}>{formatIsoDateLong(v.preferredDate)}</td>
                      <td className={td}>
                        <ViewingStatusBadge status={v.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <Section id="recent-runs" title="Latest automation runs" actions={<Link href="/admin/automation" className="link-quiet text-sm font-semibold text-bronze">Full history</Link>}>
        <RecentRuns />
      </Section>
    </div>
  );
}

function RecentRuns() {
  const repo = getRepository();
  const jobs = repo.listJobs({ limit: 6 });
  const emails = repo.listEmails({ limit: 6 });
  const items = [
    ...jobs.map((j) => ({ id: j.id, at: j.updatedAt, what: `n8n · ${j.eventType}`, badge: <JobStateBadge state={j.state} result={j.result} />, href: "/admin/automation" })),
    ...emails.map((e) => ({ id: e.id, at: e.updatedAt, what: `Email · ${EMAIL_TEMPLATE_LABELS[e.template]}`, badge: <EmailStateBadge state={e.state} />, href: `/admin/emails/${e.id}` })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);
  if (!items.length) return <p className="text-stone">Nothing has run yet.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line bg-white">
      {items.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[0.95rem]">
          <Link href={i.href} className="text-forest underline-offset-4 hover:underline">
            {i.what}
          </Link>
          <span className="flex items-center gap-4">
            {i.badge}
            <span className="text-sm text-stone">{formatTimestamp(i.at)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
