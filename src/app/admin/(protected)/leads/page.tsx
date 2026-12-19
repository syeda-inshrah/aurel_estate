import type { Metadata } from "next";
import Link from "next/link";
import { LeadStatusBadge, TierBadge } from "@/components/admin/StatusBadge";
import { EmptyState, FilterForm, PageHeader, StatTiles, tableWrap, td, th } from "@/components/admin/ui";
import { getRepository } from "@/lib/db";
import { parseLeadFilter } from "@/lib/domain/admin-filters";
import { formatTimestamp, formatUsd } from "@/lib/domain/format";
import { LEAD_SOURCE_LABELS, LEAD_SOURCES, LEAD_STATUS_LABELS, LEAD_STATUSES } from "@/lib/domain/lead";
import { QUALIFICATION_RULES, QUALIFICATION_TIERS, TIER_LABELS, TIMELINE_LABELS } from "@/lib/domain/qualification";

export const metadata: Metadata = { title: "Leads" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const filter = parseLeadFilter(sp);
  const repo = getRepository();
  const st = repo.stats().leads;
  const leads = repo.listLeads(filter);
  const exportQuery = new URLSearchParams(Object.entries({ type: "leads", ...filter }).filter(([, v]) => v) as [string, string][]);
  const filtered = Boolean(filter.tier || filter.status || filter.source || filter.q);

  return (
    <div>
      <PageHeader
        title="Leads"
        intro="Buyers captured by the concierge or a viewing request, qualified by transparent rules."
        actions={
          <a href={`/api/admin/export?${exportQuery}`} className="btn btn-outline min-h-11 text-sm" download>
            Export CSV{filtered ? " (filtered)" : ""}
          </a>
        }
      />
      <div className="mt-8">
        <StatTiles
          label="Leads by qualification"
          tiles={[
            { label: "Total", value: st.total, href: "/admin/leads" },
            ...QUALIFICATION_TIERS.map((t) => ({ label: TIER_LABELS[t], value: st.byTier[t] ?? 0, href: `/admin/leads?tier=${t}` })),
          ]}
        />
      </div>

      <details className="mt-6 border border-line bg-white px-5 py-4 text-sm">
        <summary className="cursor-pointer font-semibold text-forest">How leads are qualified</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-stone">
          {QUALIFICATION_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </details>

      <FilterForm
        action="/admin/leads"
        label="Filter leads"
        fields={[
          { name: "tier", label: "Qualification", value: filter.tier ?? "", options: QUALIFICATION_TIERS.map((t) => ({ value: t, label: TIER_LABELS[t] })) },
          { name: "status", label: "Status", value: filter.status ?? "", options: LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] })) },
          { name: "source", label: "Source", value: filter.source ?? "", options: LEAD_SOURCES.map((s) => ({ value: s, label: LEAD_SOURCE_LABELS[s] })) },
        ]}
        search={{ value: filter.q ?? "", label: "Search name, email, reference or city" }}
      />

      <p role="status" className="mt-5 text-sm text-stone">
        Showing {leads.length} {leads.length === 1 ? "lead" : "leads"}
        {filtered ? " matching the filters" : ""}.
      </p>

      {leads.length === 0 ? (
        <EmptyState title={st.total === 0 ? "No leads yet" : "No leads match"}>
          {st.total === 0 ? (
            <>
              Leads arrive when a visitor saves a search with the <Link href="/concierge" className="underline">concierge</Link> or requests a viewing. To load
              sample data, run <code className="bg-ivory-deep px-1">npm run db:seed-demo</code>.
            </>
          ) : (
            "Try a different filter or search term."
          )}
        </EmptyState>
      ) : (
        <div className={`mt-4 ${tableWrap}`}>
          <table className="w-full min-w-[60rem] text-left text-[0.95rem]">
            <caption className="sr-only">Leads, newest first</caption>
            <thead className="border-b border-line text-sm text-stone">
              <tr>
                <th scope="col" className={th}>Lead</th>
                <th scope="col" className={th}>Qualification</th>
                <th scope="col" className={th}>Looking for</th>
                <th scope="col" className={th}>Timeline</th>
                <th scope="col" className={th}>Source</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={th}>Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {leads.map((l) => (
                <tr key={l.id} className="hover:bg-ivory">
                  <th scope="row" className={`${td} font-normal`}>
                    <Link href={`/admin/leads/${l.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                      {l.name}
                    </Link>
                    <span className="block text-sm text-stone">
                      {l.reference} · {l.email}
                    </span>
                  </th>
                  <td className={td}>
                    <TierBadge tier={l.tier} score={l.score} />
                  </td>
                  <td className={`${td} text-sm`}>
                    {[l.city && (l.city === "any" ? "Any city" : l.city), l.propertyType && (l.propertyType === "any" ? "Any type" : l.propertyType), l.minBedrooms && `${l.minBedrooms}+ bd`]
                      .filter(Boolean)
                      .join(", ") || <span className="text-stone">Not stated</span>}
                    {l.budgetUsd && <span className="block text-stone">Up to {formatUsd(l.budgetUsd)}</span>}
                  </td>
                  <td className={`${td} text-sm`}>{l.timeline ? TIMELINE_LABELS[l.timeline] : <span className="text-stone">Not stated</span>}</td>
                  <td className={`${td} text-sm`}>{LEAD_SOURCE_LABELS[l.source]}</td>
                  <td className={td}>
                    <LeadStatusBadge status={l.status} />
                  </td>
                  <td className={`${td} text-sm text-stone`}>{formatTimestamp(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
