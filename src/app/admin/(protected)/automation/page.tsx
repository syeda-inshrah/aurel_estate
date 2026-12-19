import type { Metadata } from "next";
import Link from "next/link";
import { RetryAllFailed, RetryOne, RunFollowUps } from "@/components/admin/AutomationActions";
import { JobStateBadge } from "@/components/admin/StatusBadge";
import { EmptyState, FilterForm, ModeBanner, PageHeader, Section, tableWrap, td, th } from "@/components/admin/ui";
import { describeAutomation } from "@/lib/automation/describe";
import { followUpDelayDays } from "@/lib/config";
import { getRepository } from "@/lib/db";
import { parseJobFilter } from "@/lib/domain/admin-filters";
import { formatTimestamp } from "@/lib/domain/format";
import { JOB_STATE_LABELS, JOB_STATES, WEBHOOK_EVENTS } from "@/lib/domain/lead";

export const metadata: Metadata = { title: "Automation" };

const KIND_LABEL = { webhook: "n8n event", email: "Email", "follow-up-sweep": "Follow-up check" } as const;

export default async function AutomationPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filter = parseJobFilter(await searchParams);
  const repo = getRepository();
  const jobs = repo.listJobs({ ...filter, limit: 200 });
  const runs = repo.listRuns(60);
  const st = repo.stats();
  const failed = (st.jobs.byState.failed ?? 0) + (st.jobs.byState.unknown ?? 0) + (st.emails.byState.failed ?? 0) + (st.emails.byState.unknown ?? 0);

  return (
    <div>
      <PageHeader
        title="Automation"
        intro="Events sent to n8n, and a log of every delivery attempt. Leads and viewings are saved first, so the site keeps working when n8n or email is unavailable."
        actions={failed > 0 ? <RetryAllFailed /> : undefined}
      />
      <div className="mt-8">
        <ModeBanner lines={describeAutomation()} />
      </div>

      <Section id="followups-title" title="Buyer follow-ups">
        <div className="flex flex-col gap-4 border border-line bg-white p-5 md:flex-row md:items-start md:justify-between">
          <p className="max-w-2xl text-[0.95rem] text-stone">
            One reminder per buyer, {followUpDelayDays()} days after they saved a search, only if they opted in, have not unsubscribed and have not requested a
            viewing. In production the n8n follow-up workflow calls this check on a schedule; you can also run it here.
          </p>
          <RunFollowUps />
        </div>
      </Section>

      <Section id="events-title" title="n8n events">
        <FilterForm
          action="/admin/automation"
          label="Filter n8n events"
          fields={[
            { name: "state", label: "State", value: filter.state ?? "", options: JOB_STATES.map((s) => ({ value: s, label: JOB_STATE_LABELS[s] })) },
            { name: "event", label: "Event", value: filter.eventType ?? "", options: WEBHOOK_EVENTS.map((e) => ({ value: e, label: e })) },
          ]}
        />
        {jobs.length === 0 ? (
          <EmptyState title={filter.state || filter.eventType ? "No events match" : "No events yet"} />
        ) : (
          <div className={`mt-4 ${tableWrap}`}>
            <table className="w-full min-w-[52rem] text-left text-[0.95rem]">
              <caption className="sr-only">n8n events, newest first</caption>
              <thead className="border-b border-line text-sm text-stone">
                <tr>
                  <th scope="col" className={th}>Event</th>
                  <th scope="col" className={th}>State</th>
                  <th scope="col" className={th}>Attempts</th>
                  <th scope="col" className={th}>Updated</th>
                  <th scope="col" className={th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <th scope="row" className={`${td} font-normal`}>
                      <span className="font-semibold">{j.eventType}</span>
                      <span className="block text-sm">
                        {j.leadId && (
                          <Link href={`/admin/leads/${j.leadId}`} className="mr-3 text-bronze underline underline-offset-2">
                            Lead
                          </Link>
                        )}
                        {j.viewingId && (
                          <Link href={`/admin/viewings/${j.viewingId}`} className="text-bronze underline underline-offset-2">
                            Viewing
                          </Link>
                        )}
                      </span>
                    </th>
                    <td className={td}>
                      <JobStateBadge state={j.state} result={j.result} />
                      {j.lastErrorSafe && <span className="block text-sm text-error">{j.lastErrorSafe}</span>}
                    </td>
                    <td className={`${td} text-sm`}>{j.attempts}</td>
                    <td className={`${td} text-sm text-stone`}>{formatTimestamp(j.updatedAt)}</td>
                    <td className={td}>
                      <RetryOne kind="job" id={j.id} allowed={["pending", "failed", "unknown"].includes(j.state)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="runs-title" title="Execution log">
        {runs.length === 0 ? (
          <p className="text-stone">Nothing has run yet.</p>
        ) : (
          <div className={tableWrap}>
            <table className="w-full min-w-[52rem] text-left text-sm">
              <caption className="sr-only">Last 60 delivery attempts, newest first. Logs hold no personal details.</caption>
              <thead className="border-b border-line text-stone">
                <tr>
                  <th scope="col" className={th}>When</th>
                  <th scope="col" className={th}>Kind</th>
                  <th scope="col" className={th}>What</th>
                  <th scope="col" className={th}>Outcome</th>
                  <th scope="col" className={th}>Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className={`${td} whitespace-nowrap text-stone`}>{formatTimestamp(r.createdAt)}</td>
                    <td className={td}>{KIND_LABEL[r.kind]}</td>
                    <td className={td}>{r.label}</td>
                    <td className={`${td} font-semibold`}>
                      {r.outcome}
                      {r.httpStatus ? <span className="font-normal text-stone"> (HTTP {r.httpStatus})</span> : null}
                    </td>
                    <td className={`${td} text-stone`}>
                      {r.detailSafe}
                      {r.durationMs != null && <span className="block">{r.durationMs} ms</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
