import type { Metadata } from "next";
import { ConciergeChat } from "@/components/ConciergeChat";
import { conciergeTurn } from "@/lib/concierge/engine";

export const metadata: Metadata = {
  title: "Property concierge",
  description: "A conversational property concierge for six fictional Texas homes: location, budget, bedrooms, type, lifestyle and timing.",
};

export default function ConciergePage() {
  return (
    <div className="container-page grid gap-10 py-14 md:py-20 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <h1 className="text-5xl md:text-6xl">Property concierge</h1>
        <p className="mt-5 text-stone">
          Describe your search in your own words, or answer a few short questions: city, budget, bedrooms, type, lifestyle and timing. The concierge
          shows only homes that meet every requirement and explains why each one fits.
        </p>
        <div className="mt-8 space-y-4 border-t border-line pt-6 text-sm text-stone">
          <p>
            <strong className="font-semibold text-charcoal">A demonstration, not a person.</strong> The concierge is software. It is not an agent or a
            professional adviser, and it recommends only the six fictional homes on this site.
          </p>
          <p>
            <strong className="font-semibold text-charcoal">Objective preferences only.</strong> Matching uses the property facts you choose. It never
            considers who lives in an area or anything about you personally, and it never invents a home that is not listed.
          </p>
          <p>
            <strong className="font-semibold text-charcoal">You stay in control.</strong> Contact details are asked for only if you choose to save your
            search, with consent. Recommendations and follow-ups are a separate opt-in, and every such email can be unsubscribed.
          </p>
        </div>
      </div>
      <div className="lg:col-span-8">
        <ConciergeChat opening={conciergeTurn({ prefs: {} })} />
      </div>
    </div>
  );
}
