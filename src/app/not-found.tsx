import Link from "next/link";
import { DemoBanner, SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <>
      <DemoBanner />
      <SiteHeader />
      <main id="main" className="container-page py-24 md:py-32">
        <p className="text-stone">Error 404</p>
        <h1 className="mt-2 text-5xl md:text-7xl">This page isn’t part of the collection</h1>
        <p className="mt-6 max-w-lg text-stone">The address may be mistyped, or the home may not exist. The demo includes six fictional homes.</p>
        <div className="mt-9 flex flex-col gap-3 sm:flex-row">
          <Link href="/properties" className="btn btn-primary">
            Explore Properties
          </Link>
          <Link href="/" className="btn btn-outline">
            Return home
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
