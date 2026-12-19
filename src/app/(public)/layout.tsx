import { Suspense } from "react";
import { ScrollMotion } from "@/components/motion/ScrollMotion";
import { DemoBanner, SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="sr-only z-50 bg-champagne px-4 py-3 text-forest focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <DemoBanner />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <SiteFooter />
      <Suspense fallback={null}>
        <ScrollMotion />
      </Suspense>
    </>
  );
}
