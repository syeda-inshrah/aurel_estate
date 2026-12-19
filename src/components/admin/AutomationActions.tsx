"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (url: string, body: unknown, describe: (data: Record<string, unknown>) => string) => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.status === 401) return router.replace("/admin/login");
      setMessage(res.ok ? { ok: true, text: describe(data) } : { ok: false, text: String(data.error ?? "That did not work.") });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "The request did not reach the server." });
    } finally {
      setBusy(false);
    }
  };
  return { busy, message, run };
}

function Status({ message }: { message: { ok: boolean; text: string } | null }) {
  return (
    <p role="status" className={`mt-2 min-h-5 text-sm ${message?.ok === false ? "text-error" : "text-stone"}`}>
      {message?.text}
    </p>
  );
}

export function RetryAllFailed() {
  const { busy, message, run } = useAction();
  return (
    <div>
      <button type="button" className="btn btn-primary min-h-11 text-sm" disabled={busy} onClick={() => run("/api/admin/automation/retry-failed", {}, (d) => `Retried ${d.attempted} step${d.attempted === 1 ? "" : "s"}.`)}>
        {busy ? "Retrying…" : "Retry all failed"}
      </button>
      <Status message={message} />
    </div>
  );
}

export function RetryOne({ kind, id, allowed }: { kind: "job" | "email"; id: string; allowed: boolean }) {
  const { busy, message, run } = useAction();
  if (!allowed) return null;
  return (
    <div>
      <button
        type="button"
        className="text-sm font-semibold text-bronze underline underline-offset-4 disabled:opacity-50"
        disabled={busy}
        onClick={() => run("/api/admin/automation/retry", { kind, id }, (d) => `Finished: ${(d.outcome as { state?: string })?.state ?? "done"}.`)}
      >
        {busy ? "Retrying…" : "Retry"}
      </button>
      <Status message={message} />
    </div>
  );
}

export function RunFollowUps() {
  const { busy, message, run } = useAction();
  return (
    <div>
      <button type="button" className="btn btn-outline min-h-11 text-sm" disabled={busy} onClick={() => run("/api/admin/follow-ups", {}, (d) => `${d.queued} follow-up${d.queued === 1 ? "" : "s"} queued.`)}>
        {busy ? "Checking…" : "Run follow-up check now"}
      </button>
      <Status message={message} />
    </div>
  );
}
