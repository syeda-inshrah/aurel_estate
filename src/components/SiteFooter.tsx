import Link from "next/link";
import { BrandLogo } from "./BrandLogo";

export const DEMO_DISCLOSURE = "Fictional real estate demo by Axonvia — illustrative properties only. No real appointments or transactions.";

export function SiteFooter() {
  return (
    <footer data-footer className="on-dark bg-forest text-ivory">
      <div className="container-page" aria-hidden="true">
        <div data-footer-line className="h-px bg-champagne/45" />
      </div>
      <div className="container-page grid gap-10 py-16 md:grid-cols-12">
        <div data-footer-item className="md:col-span-5">
          {/* The full logo has forest lettering, so it sits on an ivory plaque */}
          <span className="inline-block bg-ivory px-7 py-6">
            <BrandLogo height={92} />
          </span>
          <p className="mt-7 max-w-sm font-display text-2xl leading-snug text-ivory/90">Exceptional spaces. Intelligent experiences.</p>
        </div>
        <nav data-footer-item aria-label="Footer" className="md:col-span-4 md:col-start-7">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 text-[0.95rem]">
            <li><Link className="link-quiet text-ivory/90" href="/properties">Properties</Link></li>
            <li><Link className="link-quiet text-ivory/90" href="/concierge">Property concierge</Link></li>
            <li><Link className="link-quiet text-ivory/90" href="/viewing">Request a viewing</Link></li>
            <li><Link className="link-quiet text-ivory/90" href="/privacy">Privacy</Link></li>
          </ul>
        </nav>
        <p data-footer-item className="text-sm text-mist md:col-span-3">
          Aurel Estates is not a licensed brokerage. Every home and price on this site is fictional, and every image is an AI-generated concept.
        </p>
      </div>
      <div className="border-t border-white/10">
        <p role="note" className="container-page py-5 text-sm text-mist">
          <strong className="font-semibold text-champagne">Demo disclosure.</strong> {DEMO_DISCLOSURE}
        </p>
      </div>
    </footer>
  );
}

/** Slim banner shown above the header on every public page. */
export function DemoBanner() {
  return (
    <div className="bg-[#0f1a15] text-mist">
      <p className="container-page py-2 text-center text-[0.8rem] leading-snug">{DEMO_DISCLOSURE}</p>
    </div>
  );
}
