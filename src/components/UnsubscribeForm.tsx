"use client";

import { useState } from "react";

/** Unsubscribing needs a click: opening the link alone (e.g. by a mail scanner) changes nothing. */
export function UnsubscribeForm({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "already" | "error">("idle");
  const [message, setMessage] = useState("");

  const submit = async () => {
    setState("busy");
    try {
      const res = await fetch("/api/unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; alreadyUnsubscribed?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "That did not work. Please try again.");
      setState(data.alreadyUnsubscribed ? "already" : "done");
    } catch (e) {
      setMessage((e as Error).message);
      setState("error");
    }
  };

  if (state === "done" || state === "already") {
    return (
      <p role="status" className="border-l-2 border-forest pl-4 text-[1.05rem]">
        {state === "done" ? "You are unsubscribed. You will not receive recommendations or follow-up reminders." : "You were already unsubscribed. Nothing else is needed."}
      </p>
    );
  }
  return (
    <div>
      <button type="button" className="btn btn-primary" onClick={submit} disabled={state === "busy"}>
        {state === "busy" ? "Unsubscribing…" : "Unsubscribe from recommendations"}
      </button>
      {state === "error" && (
        <p role="alert" className="mt-3 text-error">
          {message}
        </p>
      )}
    </div>
  );
}
