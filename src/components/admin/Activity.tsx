import Link from "next/link";
import type { AutomationJob, EmailMessage } from "@/lib/domain/lead";
import { EMAIL_TEMPLATE_LABELS } from "@/lib/domain/lead";
import { formatTimestamp } from "@/lib/domain/format";
import { RetryOne } from "./AutomationActions";
import { EmailStateBadge, JobStateBadge } from "./StatusBadge";

const RETRYABLE = ["pending", "failed", "unknown"];

export function EmailList({ emails }: { emails: EmailMessage[] }) {
  if (!emails.length) return <p className="text-sm text-stone">No emails yet.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {emails.map((e) => (
        <li key={e.id} className="py-3 text-sm">
          <p className="flex flex-wrap justify-between gap-2">
            <Link href={`/admin/emails/${e.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
              {EMAIL_TEMPLATE_LABELS[e.template]}
            </Link>
            <EmailStateBadge state={e.state} />
          </p>
          <p className="text-stone">
            To {e.toAddress}. {e.attempts} attempt{e.attempts === 1 ? "" : "s"}. Updated {formatTimestamp(e.updatedAt)}.
          </p>
          {e.lastErrorSafe && <p className={e.state === "skipped" ? "text-stone" : "text-error"}>{e.lastErrorSafe}</p>}
          <RetryOne kind="email" id={e.id} allowed={RETRYABLE.includes(e.state)} />
        </li>
      ))}
    </ul>
  );
}

export function JobList({ jobs }: { jobs: AutomationJob[] }) {
  if (!jobs.length) return <p className="text-sm text-stone">No automation events yet.</p>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {jobs.map((j) => (
        <li key={j.id} className="py-3 text-sm">
          <p className="flex flex-wrap justify-between gap-2">
            <span className="font-semibold">{j.eventType}</span>
            <JobStateBadge state={j.state} result={j.result} />
          </p>
          <p className="text-stone">
            {j.attempts} attempt{j.attempts === 1 ? "" : "s"}. Updated {formatTimestamp(j.updatedAt)}.
          </p>
          {j.lastErrorSafe && <p className="text-error">{j.lastErrorSafe}</p>}
          <RetryOne kind="job" id={j.id} allowed={RETRYABLE.includes(j.state)} />
        </li>
      ))}
    </ul>
  );
}
