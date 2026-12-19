import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RetryOne } from "@/components/admin/AutomationActions";
import { EmailStateBadge } from "@/components/admin/StatusBadge";
import { UUID_RE } from "@/lib/auth/api";
import { appUrl } from "@/lib/config";
import { getRepository } from "@/lib/db";
import { formatTimestamp } from "@/lib/domain/format";
import { EMAIL_TEMPLATE_LABELS } from "@/lib/domain/lead";

export const metadata: Metadata = { title: "Email preview" };

const CATEGORY: Record<string, string> = {
  transactional: "Transactional: sent because of something the buyer did",
  marketing: "Marketing: sent only with opt-in, re-checked at send time",
  internal: "Internal: sent to the Aurel Estates desk",
};

export default async function EmailDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const repo = getRepository();
  const email = repo.getEmail(id);
  if (!email) notFound();
  const runs = repo.listRuns(20, id);
  // Absolute links in the email point at APP_URL; the preview loads the same images from this server.
  const base = appUrl().replace(/\/$/, "");
  const previewHtml = email.html.split(base + "/").join("/");

  const rows: [string, React.ReactNode][] = [
    ["To", email.toAddress],
    ["Subject", email.subject],
    ["Type", CATEGORY[email.category] ?? email.category],
    ["Delivery", <EmailStateBadge key="s" state={email.state} />],
    ["Transport", email.transport ?? "Not attempted yet"],
    ["Message ID", email.providerMessageId ?? "None"],
    ["Attempts", String(email.attempts)],
    ["Created", formatTimestamp(email.createdAt)],
    ["Delivered", email.deliveredAt ? formatTimestamp(email.deliveredAt) : "Not delivered"],
  ];

  return (
    <div>
      <Link href="/admin/emails" className="link-quiet text-sm font-semibold text-bronze">
        All emails
      </Link>
      <h1 className="mt-4 text-5xl">{EMAIL_TEMPLATE_LABELS[email.template]}</h1>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-4">
          <dl className="divide-y divide-line border-y border-line bg-white text-[0.95rem]">
            {rows.map(([k, v]) => (
              <div key={k} className="px-4 py-2.5">
                <dt className="text-sm text-stone">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {email.lastErrorSafe && <p className={`border-l-2 pl-3 text-sm ${email.state === "skipped" ? "border-stone text-stone" : "border-error text-error"}`}>{email.lastErrorSafe}</p>}
          <RetryOne kind="email" id={email.id} allowed={["pending", "failed", "unknown"].includes(email.state)} />
          {(email.leadId || email.viewingId) && (
            <p className="flex flex-col gap-1 text-sm">
              {email.leadId && (
                <Link href={`/admin/leads/${email.leadId}`} className="font-semibold text-bronze underline underline-offset-4">
                  Open the lead
                </Link>
              )}
              {email.viewingId && (
                <Link href={`/admin/viewings/${email.viewingId}`} className="font-semibold text-bronze underline underline-offset-4">
                  Open the viewing request
                </Link>
              )}
            </p>
          )}
          <section aria-labelledby="runs-title">
            <h2 id="runs-title" className="text-2xl">
              Delivery log
            </h2>
            {runs.length === 0 ? (
              <p className="mt-2 text-sm text-stone">No attempts yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
                {runs.map((r) => (
                  <li key={r.id} className="py-2">
                    <span className="font-semibold">{r.outcome}</span> <span className="text-stone">{formatTimestamp(r.createdAt)}{r.durationMs != null ? `, ${r.durationMs} ms` : ""}</span>
                    {r.detailSafe && <span className="block text-stone">{r.detailSafe}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="lg:col-span-8">
          <h2 className="sr-only">Preview</h2>
          <p className="mb-3 text-sm text-stone">Preview, rendered with scripts disabled.</p>
          <iframe title={`Preview of the ${EMAIL_TEMPLATE_LABELS[email.template]} email`} sandbox="" srcDoc={previewHtml} className="h-[52rem] w-full border border-line bg-white" />
          <details className="mt-4 border border-line bg-white px-5 py-3 text-sm">
            <summary className="cursor-pointer font-semibold text-forest">Plain-text version</summary>
            <pre className="mt-3 whitespace-pre-wrap font-sans text-stone">{email.text}</pre>
          </details>
        </div>
      </div>
    </div>
  );
}
