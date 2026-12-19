import type { Metadata } from "next";
import Link from "next/link";
import { EmailStateBadge } from "@/components/admin/StatusBadge";
import { EmptyState, FilterForm, ModeBanner, PageHeader, tableWrap, td, th } from "@/components/admin/ui";
import { describeAutomation } from "@/lib/automation/describe";
import { getRepository } from "@/lib/db";
import { parseEmailFilter } from "@/lib/domain/admin-filters";
import { formatTimestamp } from "@/lib/domain/format";
import { EMAIL_STATE_LABELS, EMAIL_STATES, EMAIL_TEMPLATE_LABELS, EMAIL_TEMPLATES } from "@/lib/domain/lead";

export const metadata: Metadata = { title: "Emails" };

export default async function EmailsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseEmailFilter(await searchParams);
  const emails = getRepository().listEmails(filter);
  const filtered = Boolean(filter.state || filter.template || filter.q);

  return (
    <div>
      <PageHeader title="Emails" intro="Every email the site has prepared, with its delivery status. Open one to preview exactly what the recipient sees." />
      <div className="mt-8">
        <ModeBanner lines={describeAutomation().filter((l) => l.area === "email")} />
      </div>

      <FilterForm
        action="/admin/emails"
        label="Filter emails"
        fields={[
          { name: "template", label: "Email", value: filter.template ?? "", options: EMAIL_TEMPLATES.map((t) => ({ value: t, label: EMAIL_TEMPLATE_LABELS[t] })) },
          { name: "state", label: "Delivery", value: filter.state ?? "", options: EMAIL_STATES.map((s) => ({ value: s, label: EMAIL_STATE_LABELS[s] })) },
        ]}
        search={{ value: filter.q ?? "", label: "Search recipient or subject" }}
      />

      <p role="status" className="mt-5 text-sm text-stone">
        Showing {emails.length} {emails.length === 1 ? "email" : "emails"}
        {filtered ? " matching the filters" : ""}.
      </p>

      {emails.length === 0 ? (
        <EmptyState title={filtered ? "No emails match" : "No emails yet"}>
          {filtered ? "Try a different filter." : "Emails are prepared when a buyer saves a search, requests a viewing, or a viewing is confirmed or cancelled."}
        </EmptyState>
      ) : (
        <div className={`mt-4 ${tableWrap}`}>
          <table className="w-full min-w-[52rem] text-left text-[0.95rem]">
            <caption className="sr-only">Emails, newest first</caption>
            <thead className="border-b border-line text-sm text-stone">
              <tr>
                <th scope="col" className={th}>Email</th>
                <th scope="col" className={th}>To</th>
                <th scope="col" className={th}>Delivery</th>
                <th scope="col" className={th}>Attempts</th>
                <th scope="col" className={th}>Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {emails.map((e) => (
                <tr key={e.id} className="hover:bg-ivory">
                  <th scope="row" className={`${td} font-normal`}>
                    <Link href={`/admin/emails/${e.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                      {EMAIL_TEMPLATE_LABELS[e.template]}
                    </Link>
                    <span className="block text-sm text-stone">{e.subject}</span>
                  </th>
                  <td className={`${td} text-sm`}>{e.toAddress}</td>
                  <td className={td}>
                    <EmailStateBadge state={e.state} />
                  </td>
                  <td className={`${td} text-sm`}>{e.attempts}</td>
                  <td className={`${td} text-sm text-stone`}>{formatTimestamp(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
