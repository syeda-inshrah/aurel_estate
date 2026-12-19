"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatIsoDateLong } from "@/lib/domain/format";
import type { Receipt } from "@/lib/domain/lead";
import { TIME_WINDOWS, type TimeWindow } from "@/lib/domain/viewing";
import { RECEIPT_KEY } from "./ViewingForm";

/**
 * The receipt is handed over in sessionStorage, so the URL carries no
 * reference, name or email, and nothing is fetched from the server.
 */
export function ReceiptView() {
  const [receipt, setReceipt] = useState<(Receipt & { duplicate?: false | "submission" | "open-request" | boolean }) | null | undefined>(undefined);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(RECEIPT_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser-only storage after mount
      setReceipt(raw ? (JSON.parse(raw) as Receipt) : null);
    } catch {
      setReceipt(null);
    }
  }, []);

  useEffect(() => {
    if (receipt) headingRef.current?.focus();
  }, [receipt]);

  if (receipt === undefined) return <p className="text-stone">Loading your receipt…</p>;

  if (!receipt) {
    return (
      <div>
        <h1 className="text-5xl md:text-6xl">No recent request in this tab</h1>
        <p className="mt-5 max-w-lg text-stone">
          Receipts are shown once, in the browser tab where the request was sent. To make a new demo request, start from the viewing form.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/viewing" className="btn btn-primary">
            Request a Demo Viewing
          </Link>
          <Link href="/properties" className="btn btn-outline">
            Explore Properties
          </Link>
        </div>
      </div>
    );
  }

  const window = TIME_WINDOWS[receipt.timeWindow as TimeWindow] ?? receipt.timeWindow;
  return (
    <div>
      <p className="text-stone">Demo request receipt</p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-5xl outline-none md:text-6xl">
        {receipt.duplicate === "open-request" ? "You already have a request for this home" : "Your viewing request is received"}
      </h1>
      <p className="mt-5 max-w-xl text-stone">
        {receipt.duplicate === "open-request"
          ? "To avoid double bookings, each home can have one open request per email address. Here is your existing request; nothing new was created."
          : receipt.duplicate
            ? "This request had already been received, so nothing new was created. Here is the original receipt."
            : "Thank you. Your request has been stored and given the reference below."}
      </p>
      <p className="mt-4 max-w-xl border-l-2 border-bronze pl-4 font-semibold">
        {receipt.status === "confirmed"
          ? "This viewing has been confirmed by an advisor."
          : receipt.status === "cancelled"
            ? "This viewing request was cancelled."
            : "Pending confirmation. This is not yet an appointment: an advisor reviews the time first."}
      </p>

      <dl className="mt-10 max-w-xl divide-y divide-line border-y border-line">
        {[
          ["Reference", receipt.reference],
          ["Home", `${receipt.propertyName} (${receipt.propertyId})`],
          ["Preferred date", formatIsoDateLong(receipt.preferredDate)],
          ["Preferred time", `${window} (America/Chicago)`],
          ["Status", receipt.status === "confirmed" ? "Confirmed" : receipt.status === "cancelled" ? "Cancelled" : "Pending confirmation"],
        ].map(([k, v]) => (
          <div key={k} className="grid gap-1 py-3.5 sm:grid-cols-3">
            <dt className="text-stone">{k}</dt>
            <dd className={`sm:col-span-2 ${k === "Reference" ? "font-display text-3xl leading-none text-forest" : "font-semibold"}`}>{v}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-12 text-3xl">What happens next</h2>
      <ol className="mt-4 max-w-xl list-decimal space-y-2 pl-5 text-stone marker:text-bronze">
        <li>You receive an email acknowledging the request. It says the time is pending, not confirmed.</li>
        <li>An advisor reviews the request in the dashboard and confirms or cancels it.</li>
        <li>Once confirmed, you receive a separate confirmation email. In this demo, emails go to a local mock outbox unless real delivery has been configured, and no real viewing takes place.</li>
      </ol>

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link href="/properties" className="btn btn-primary">
          Explore Properties
        </Link>
        <Link href="/concierge" className="btn btn-outline">
          Ask the Property Concierge
        </Link>
      </div>
    </div>
  );
}
