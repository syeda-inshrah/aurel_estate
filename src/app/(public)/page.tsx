import Link from "next/link";
import { PropertyCard } from "@/components/PropertyCard";
import { BrandLogo } from "@/components/BrandLogo";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { PropertyShowcase } from "@/components/motion/PropertyShowcase";
import { RevealWords } from "@/components/motion/RevealWords";
import { ABOUT_IMAGE, getFeaturedProperties, HERO_IMAGE, PROPERTIES } from "@/data/properties";

export default function HomePage() {
  const [lead, ...rest] = getFeaturedProperties();

  return (
    <>
      {/* Hero: the supplied 1672×941 image at its native ratio and never wider than its source,
          so it is neither cropped nor upscaled. On small screens the headline sits below it. */}
      <section data-hero aria-labelledby="hero-title" className="on-dark relative overflow-hidden bg-forest text-ivory">
        <div className="relative mx-auto max-w-[1672px]">
          <div className="relative aspect-[1672/941] overflow-hidden">
            {/* Parallax moves this wrapper; the image itself settles from a slight zoom. */}
            <div data-hero-media className="absolute inset-0 will-change-transform">
              <ResponsiveImage
                src={HERO_IMAGE.src}
                alt={HERO_IMAGE.alt}
                eager
                sizes="(min-width: 1672px) 1672px, 100vw"
                className="hero-settle object-cover"
              />
            </div>
            <div className="hero-veil absolute inset-0 bg-forest" aria-hidden="true" />
            <div className="absolute inset-0 hidden bg-gradient-to-r from-forest/80 via-forest/35 to-transparent md:block" aria-hidden="true" />
            <p className="absolute bottom-2 right-3 bg-forest/75 px-2 py-0.5 text-xs text-ivory md:bottom-auto md:top-3">AI-generated concept image, not a real property</p>
          </div>
          <div data-hero-copy className="container-page md:absolute md:inset-0 md:flex md:items-center">
            <h1
              id="hero-title"
              className="hero-rise hero-words pt-10 text-[clamp(2.9rem,7.4vw,7rem)] font-light leading-[0.95] text-ivory md:max-w-[66rem] md:pb-28 md:pt-0"
            >
              <RevealWords text="Beyond a property." />
              <span className="block sm:pl-[0.6em]">
                <RevealWords text="A place to belong." start={3} />
              </span>
            </h1>
          </div>
        </div>

        {/* Forest panel; on md+ it overlaps the image's lower edge */}
        <div className="container-page relative pb-14 md:pb-0">
          <div className="hero-rise relative bg-forest pt-6 [animation-delay:1100ms] [animation-duration:1.3s] md:-mt-24 md:w-[min(100%,40rem)] md:p-10 md:pb-12">
            <p className="font-display text-2xl leading-snug text-champagne md:text-[1.75rem]">Exceptional spaces. Intelligent experiences.</p>
            <p className="mt-3 max-w-md text-ivory/85">Discover exceptional homes, thoughtfully matched to your lifestyle.</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link href="/properties" className="btn btn-champagne">
                Explore Properties
              </Link>
              <Link href="/concierge" className="btn btn-outline-light">
                Ask the Property Concierge
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Featured listings */}
      <section aria-labelledby="featured-title" className="container-page py-20 md:py-28">
        <div className="grid gap-6 md:grid-cols-12 md:items-end">
          <h2 id="featured-title" data-words className="text-5xl md:col-span-6 md:text-6xl">
            <RevealWords text="Featured homes" />
          </h2>
          <p data-reveal="0.2" className="max-w-md text-stone md:col-span-5 md:col-start-8">
            Three of the six fictional residences in this demonstration, from a penthouse above the river to a lakeside villa. Prices are illustrative.
          </p>
        </div>
        <div data-stagger className="mt-12 space-y-16">
          <div data-stagger-item>
            <PropertyCard property={lead} size="large" parallax />
          </div>
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2">
            {rest.map((p) => (
              <div key={p.id} data-stagger-item>
                <PropertyCard property={p} />
              </div>
            ))}
          </div>
        </div>
        <div data-reveal className="mt-14 border-t border-line pt-6">
          <Link href="/properties" className="btn btn-outline">
            View all {PROPERTIES.length} homes
          </Link>
        </div>
      </section>

      {/* Concierge introduction */}
      <section aria-labelledby="concierge-title" className="on-dark bg-forest text-ivory">
        <div className="container-page grid gap-12 py-20 md:grid-cols-12 md:py-28">
          <div className="md:col-span-6">
            <h2 id="concierge-title" data-words className="text-5xl md:text-6xl">
              <RevealWords text="A discreet advisor for the search" />
            </h2>
            <p data-reveal="0.15" className="mt-6 max-w-lg text-ivory/85">
              The property concierge asks four short questions, then shows only the homes that meet every one of them, with the reasons each was chosen.
              If nothing fits, it tells you so and lets you decide what to widen.
            </p>
            <div data-reveal="0.3">
              <Link href="/concierge" className="btn btn-champagne mt-9">
                Ask the Property Concierge
              </Link>
            </div>
          </div>
          <div data-reveal="0.2" className="md:col-span-5 md:col-start-8">
            <h3 className="font-sans text-sm font-semibold text-champagne">What it asks</h3>
            <ol className="mt-4 divide-y divide-white/10 border-y border-white/10">
              {["Which Texas city you prefer", "Your maximum budget, in US dollars", "The minimum number of bedrooms", "A preferred kind of home, if any"].map((q, i) => (
                <li key={q} className="flex gap-5 py-4">
                  <span className="font-display text-2xl leading-none text-champagne" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="text-ivory/90">{q}</span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-sm text-mist">
              A guided, rule-based demonstration, not a person or professional adviser. It recommends only the six fictional homes on this site.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-title" className="container-page py-20 md:py-28">
        <h2 id="how-title" data-words className="text-5xl md:text-6xl">
          <RevealWords text="How it works" />
        </h2>
        <ol data-stagger className="mt-12 grid gap-10 md:grid-cols-3 md:gap-12">
          {[
            ["Explore the homes", "Filter by city, budget, bedrooms and type, or search by feature such as terrace or study."],
            ["Ask the concierge", "Answer a few questions and see the homes that match, with the reasons for each."],
            ["Request a demo viewing", "Choose a date and time window. You receive a reference, and the request appears in the demo dashboard. No real viewing is booked."],
          ].map(([title, body], i) => (
            <li key={title} data-stagger-item className="border-t border-forest pt-6">
              <span className="font-display text-5xl leading-none text-bronze" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="mt-4 text-3xl">{title}</h3>
              <p className="mt-3 text-stone">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* The whole collection, moved sideways by scrolling on wide screens */}
      <PropertyShowcase properties={PROPERTIES} />

      {/* About */}
      <section id="about" aria-labelledby="about-title" className="scroll-mt-24 bg-ivory-deep">
        <div className="container-page grid gap-10 py-20 md:grid-cols-12 md:items-center md:py-28">
          <figure className="md:col-span-6">
            <div data-curtain className="relative aspect-[4/3] overflow-hidden bg-ivory">
              <ResponsiveImage src={ABOUT_IMAGE.src} alt={ABOUT_IMAGE.alt} sizes="(min-width: 1280px) 620px, 50vw" className="object-cover" />
            </div>
            <figcaption className="mt-2 text-xs text-stone">AI-generated concept image</figcaption>
          </figure>
          <div className="md:col-span-5 md:col-start-8">
            <div data-reveal>
              <BrandLogo height={88} />
            </div>
            <h2 id="about-title" data-words className="mt-10 text-5xl md:text-[3.25rem]">
              <RevealWords text="About this demonstration" />
            </h2>
            <div data-reveal="0.2" className="mt-6 space-y-5 text-[1.075rem]">
              <p>
                Aurel Estates is a fictional brand created by Axonvia to show how a considered property website and intelligent lead management can work as
                one system: browsing, guided matching, a viewing request, and a managed inquiry on the other side.
              </p>
              <p className="text-stone">
                It is not a brokerage and has no clients, listings, sales or partners. The homes and prices are fictional, the images are AI-generated
                concepts, and nothing submitted here books a real appointment.
              </p>
              <Link href="/privacy" className="link-quiet inline-block font-semibold text-bronze">
                How demo data is handled
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Contact CTA */}
      <section aria-labelledby="cta-title" className="container-page py-20 md:py-24">
        <div className="grid gap-8 border-y border-forest py-12 md:grid-cols-12 md:items-center">
          <h2 id="cta-title" data-words className="text-4xl md:col-span-7 md:text-5xl">
            <RevealWords text="Found a home worth seeing?" />
          </h2>
          <div data-reveal="0.25" className="flex flex-col gap-3 sm:flex-row md:col-span-5 md:justify-end">
            <Link href="/viewing" className="btn btn-primary">
              Request a Demo Viewing
            </Link>
            <Link href="/properties" className="btn btn-outline">
              Explore Properties
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
