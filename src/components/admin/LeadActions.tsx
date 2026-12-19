"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LEAD_STATUS_LABELS, LEAD_STATUSES, type LeadStatus, type ViewingStatus } from "@/lib/domain/lead";

export function StatusControl({ leadId, status }: { leadId: string; status: LeadStatus }) {
  const router = useRouter();
  const [value, setValue] = useState<LeadStatus>(status);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/leads/${leadId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: value }) });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401) return router.replace("/admin/login");
      if (!res.ok) throw new Error(data?.error ?? "Status could not be saved.");
      setMessage({ ok: true, text: `Status saved as ${LEAD_STATUS_LABELS[value]}.` });
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <label htmlFor="lead-status" className="field-label">
        Lead status
      </label>
      <div className="flex gap-2">
        <select id="lead-status" className="field" value={value} onChange={(e) => setValue(e.target.value as LeadStatus)}>
          {LEAD_STATUSES.map((s) => (
            <option key={s} value={s}>
              {LEAD_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-primary shrink-0" onClick={save} disabled={busy || value === status}>
          {busy ? "Saving…" : "Save status"}
        </button>
      </div>
      <p role="status" className={`mt-2 min-h-6 text-sm ${message?.ok === false ? "text-error" : "text-stone"}`}>
        {message?.text}
      </p>
    </div>
  );
}

/** Confirm or cancel a viewing request. The buyer is emailed automatically after either decision. */
export function ViewingDecision({ viewingId, status }: { viewingId: string; status: ViewingStatus }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"confirm" | "cancel" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const decide = async (action: "confirm" | "cancel") => {
    setBusy(action);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/viewings/${viewingId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, note: note || undefined }) });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401) return router.replace("/admin/login");
      if (!res.ok) throw new Error(data?.error ?? "That did not work.");
      setMessage({ ok: true, text: action === "confirm" ? "Confirmed. The buyer's confirmation email is queued." : "Cancelled. The buyer's cancellation email is queued." });
      setNote("");
      router.refresh();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  if (status === "cancelled") return <p className="text-stone">This request is cancelled. No further action is available.</p>;
  return (
    <div>
      <label htmlFor="viewing-note" className="field-label">
        Note to the buyer <span className="font-normal text-stone">(optional, included in the email)</span>
      </label>
      <textarea id="viewing-note" rows={3} maxLength={300} className="field" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="mt-3 flex flex-wrap gap-2">
        {status === "pending" && (
          <button type="button" className="btn btn-primary min-h-11 text-sm" disabled={busy !== null} onClick={() => decide("confirm")}>
            {busy === "confirm" ? "Confirming…" : "Confirm viewing"}
          </button>
        )}
        <button type="button" className="btn btn-outline min-h-11 text-sm" disabled={busy !== null} onClick={() => decide("cancel")}>
          {busy === "cancel" ? "Cancelling…" : status === "confirmed" ? "Cancel confirmed viewing" : "Cancel request"}
        </button>
      </div>
      <p role="status" className={`mt-2 min-h-6 text-sm ${message?.ok === false ? "text-error" : "text-stone"}`}>
        {message?.text}
      </p>
    </div>
  );
}
