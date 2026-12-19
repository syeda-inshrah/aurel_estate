import type { Metadata } from "next";
import { UnsubscribeForm } from "@/components/UnsubscribeForm";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(sp.token) ? sp.token : "";
  return (
    <div className="container-page max-w-2xl py-16 md:py-24">
      <h1 className="text-5xl md:text-6xl">Email preferences</h1>
      <p className="mt-5 text-stone">
        Stop personalized recommendations and follow-up reminders from Aurel Estates. Messages about a viewing you requested (received, confirmed or
        cancelled) are not affected.
      </p>
      <div className="mt-10">
        {token ? (
          <UnsubscribeForm token={token} />
        ) : (
          <p role="alert" className="border-l-2 border-error pl-4">
            This link is incomplete. Please use the full unsubscribe link from the email.
          </p>
        )}
      </div>
    </div>
  );
}
