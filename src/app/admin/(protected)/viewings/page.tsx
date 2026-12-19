import type { Metadata } from "next";
import Link from "next/link";
import { ViewingStatusBadge } from "@/components/admin/StatusBadge";
import { EmptyState, FilterForm, PageHeader, StatTiles, tableWrap, td, th } from "@/components/admin/ui";
import { getPropertyById } from "@/data/properties";
import { getRepository } from "@/lib/db";
import { parseViewingFilter } from "@/lib/domain/admin-filters";
import { formatIsoDateLong, formatTimestamp } from "@/lib/domain/format";
import { VIEWING_STATUS_LABELS, VIEWING_STATUSES } from "@/lib/domain/lead";
import { TIME_WINDOWS, type TimeWindow } from "@/lib/domain/viewing";

export const metadata: Metadata = { title: "Viewing requests" };

export default async function ViewingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseViewingFilter(await searchParams);
  const repo = getRepository();
  const st = repo.stats().viewings;
  const viewings = repo.listViewings(filter);
  const exportQuery = new URLSearchParams(Object.entries({ type: "viewings", ...filter }).filter(([, v]) => v) as [string, string][]);
  const filtered = Boolean(filter.status || filter.q);

  return (
    <div>
      <PageHeader
        title="Viewing requests"
        intro="Requests stay pending until you confirm or cancel them. The buyer is emailed automatically after either decision."
        actions={
          <a href={`/api/admin/export?${exportQuery}`} className="btn btn-outline min-h-11 text-sm" download>
            Export CSV{filtered ? " (filtered)" : ""}
          </a>
        }
      />
      <div className="mt-8">
        <StatTiles
          label="Viewing requests by status"
          tiles={[
            { label: "Total", value: st.total, href: "/admin/viewings" },
            ...VIEWING_STATUSES.map((s) => ({ label: VIEWING_STATUS_LABELS[s], value: st.byStatus[s] ?? 0, href: `/admin/viewings?status=${s}` })),
          ]}
        />
      </div>

      <FilterForm
        action="/admin/viewings"
        label="Filter viewing requests"
        fields={[{ name: "status", label: "Status", value: filter.status ?? "", options: VIEWING_STATUSES.map((s) => ({ value: s, label: VIEWING_STATUS_LABELS[s] })) }]}
        search={{ value: filter.q ?? "", label: "Search name, email, reference or home" }}
      />

      <p role="status" className="mt-5 text-sm text-stone">
        Showing {viewings.length} {viewings.length === 1 ? "request" : "requests"}
        {filtered ? " matching the filters" : ""}.
      </p>

      {viewings.length === 0 ? (
        <EmptyState title={st.total === 0 ? "No viewing requests yet" : "No requests match"}>
          {st.total === 0 ? (
            <>
              Requests arrive from the <Link href="/viewing" className="underline">viewing form</Link> and from concierge recommendations.
            </>
          ) : (
            "Try a different status or search term."
          )}
        </EmptyState>
      ) : (
        <div className={`mt-4 ${tableWrap}`}>
          <table className="w-full min-w-[56rem] text-left text-[0.95rem]">
            <caption className="sr-only">Viewing requests, newest first</caption>
            <thead className="border-b border-line text-sm text-stone">
              <tr>
                <th scope="col" className={th}>Reference</th>
                <th scope="col" className={th}>Buyer</th>
                <th scope="col" className={th}>Home</th>
                <th scope="col" className={th}>Requested for</th>
                <th scope="col" className={th}>Status</th>
                <th scope="col" className={th}>Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {viewings.map((v) => (
                <tr key={v.id} className="hover:bg-ivory">
                  <th scope="row" className={`${td} font-semibold`}>
                    <Link href={`/admin/viewings/${v.id}`} className="text-forest underline-offset-4 hover:underline">
                      {v.reference}
                    </Link>
                  </th>
                  <td className={td}>
                    {v.name}
                    <span className="block text-sm text-stone">{v.email}</span>
                  </td>
                  <td className={td}>{getPropertyById(v.propertyId)?.name ?? v.propertyId}</td>
                  <td className={td}>
                    {formatIsoDateLong(v.preferredDate)}
                    <span className="block text-sm text-stone">{TIME_WINDOWS[v.timeWindow as TimeWindow]?.split(",")[0]}</span>
                  </td>
                  <td className={td}>
                    <ViewingStatusBadge status={v.status} />
                  </td>
                  <td className={`${td} text-sm text-stone`}>{formatTimestamp(v.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
