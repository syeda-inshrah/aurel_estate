import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", description: "How the Aurel Estates demo handles the data entered into it." };

const SECTIONS: [string, string[]][] = [
  [
    "What this site is",
    [
      "Aurel Estates is a fictional real estate demonstration built by Axonvia. It is not a brokerage, does not list real homes and does not arrange real viewings.",
      "This page describes how the local demo handles data. It is a draft for review before any public publication, not legal advice.",
    ],
  ],
  [
    "Please use fictional details",
    [
      "The concierge and the viewing form can ask for a name, an email address and, optionally, a phone number. Please enter sample information, such as the data the “Fill with sample data” button provides. Do not enter real personal details.",
    ],
  ],
  [
    "What is stored, and where",
    [
      "Your details are stored only after you agree to it: by ticking the consent box when you save a search with the concierge, or when you send a viewing request. They are saved in a database file on the computer running the demo.",
      "Stored with them: your search preferences (city, budget, bedrooms, type, lifestyle and buying timeline), the homes you looked at, any viewing requests and their status, the emails prepared for you, and the times you gave consent.",
      "Each buyer is given a qualification (Hot, Warm or Cold) to help an advisor prioritise. It uses only your stated buying timeline, whether you asked for a viewing, whether your budget fits a listing, and whether you left a phone number. It never uses personal or protected characteristics, and lifestyle preferences are not scored.",
      "Concierge conversations are kept only in your browser tab (session storage) and disappear when the tab is closed. Contact details you type while saving a search are not kept there.",
    ],
  ],
  [
    "Emails",
    [
      "Emails about something you did (your search being saved, a viewing request being received, confirmed or cancelled) are sent because of that action.",
      "Personalised recommendations and a single follow-up reminder are sent only if you tick the separate, optional box. Every such email has an unsubscribe link, and unsubscribing takes effect immediately, including for messages already queued.",
      "In this demo, emails are stored in a local outbox for the site owner to preview and are not delivered, unless the owner has configured real delivery. Even then, a safety setting redirects every message to the owner’s own test inbox.",
    ],
  ],
  [
    "What is sent elsewhere",
    [
      "By default, nothing leaves the computer running the demo.",
      "If the owner connects an automation service (n8n), it receives the minimum needed for each step: references, statuses and, only for a new lead record, your name, email and search preferences. Phone numbers and notes are never sent.",
      "If the optional AI concierge is enabled, only the search text you type into the concierge is sent to the configured AI provider, after any email addresses or phone numbers in it are removed.",
      "There is no analytics, advertising or tracking on this site.",
    ],
  ],
  [
    "Who can see your details",
    ["Only a signed-in administrator of the demo can view stored leads and requests. There is no public access to them."],
  ],
  [
    "Retention and deletion",
    ["Demo data can be deleted at any time by the site owner with the reset script described in the project README. No retention period has been set for a public deployment yet; that must be decided before real data is accepted."],
  ],
];

export default function PrivacyPage() {
  return (
    <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <h1 className="text-5xl md:text-6xl">Privacy and demo data</h1>
        <p className="mt-5 text-stone">Draft for founder review. Last updated 17 December 2026.</p>
      </div>
      <div className="space-y-10 lg:col-span-7 lg:col-start-6">
        {SECTIONS.map(([title, paras]) => (
          <section key={title} className="border-t border-line pt-6">
            <h2 className="text-3xl">{title}</h2>
            <div className="mt-3 space-y-3 text-stone">
              {paras.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
