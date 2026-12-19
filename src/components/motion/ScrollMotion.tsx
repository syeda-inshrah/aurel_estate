"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/**
 * Scroll-driven motion for the public site, as progressive enhancement:
 * - GSAP + ScrollTrigger are loaded after the page is interactive, so they never block first paint.
 * - Nothing is hidden by CSS. Elements are only prepared once JS runs, and anything already in
 *   view at that moment is left untouched (no flash). Above-the-fold entrances are pure CSS.
 * - With prefers-reduced-motion: reduce, none of this runs.
 *
 * Markup hooks (all optional):
 *   data-words              heading built with <RevealWords>: words rise in sequence
 *   data-reveal             fades and rises once
 *   data-stagger            children with data-stagger-item enter one after another
 *   data-parallax           an image that drifts slowly inside its (overflow-hidden) frame
 *   data-hero / data-hero-media / data-hero-copy   hero parallax
 *   data-curtain            image frame revealed by a scroll-scrubbed wipe
 *   data-showcase / data-showcase-track / data-showcase-progress   pinned horizontal showcase (md+)
 *   data-footer / data-footer-line / data-footer-item
 */
export function ScrollMotion() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};

    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ease = "power3.out";
      const vh = () => window.innerHeight;
      const inView = (el: Element) => el.getBoundingClientRect().top < vh() * 0.9;
      const all = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T & Element>(sel)) as T[];

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Hero: the image drifts at a third of the scroll speed; the headline lifts and softens.
        all("[data-hero]").forEach((hero) => {
          const media = hero.querySelector("[data-hero-media]");
          const copy = hero.querySelector("[data-hero-copy]");
          const st = { trigger: hero, start: "top top", end: "bottom top", scrub: true };
          if (media) gsap.to(media, { y: () => hero.offsetHeight * 0.3, ease: "none", scrollTrigger: st });
          if (copy) gsap.to(copy, { y: () => -hero.offsetHeight * 0.08, opacity: 0.35, ease: "none", scrollTrigger: { ...st, end: "60% top" } });
        });

        all("[data-words]").forEach((h) => {
          if (inView(h)) return;
          gsap.from(all(".rw-i", h), {
            yPercent: 110,
            duration: 1.15,
            ease,
            stagger: 0.07,
            scrollTrigger: { trigger: h, start: "top 88%", once: true },
          });
        });

        all("[data-reveal]").forEach((el) => {
          if (inView(el)) return;
          gsap.from(el, {
            y: 32,
            opacity: 0,
            duration: 1.2,
            ease,
            delay: Number(el.dataset.reveal) || 0,
            clearProps: "transform,opacity",
            scrollTrigger: { trigger: el, start: "top 90%", once: true },
          });
        });

        all("[data-stagger]").forEach((group) => {
          const items = all("[data-stagger-item]", group).filter((el) => !inView(el));
          if (!items.length) return;
          gsap.set(items, { y: 48, opacity: 0 });
          ScrollTrigger.batch(items, {
            start: "top 92%",
            once: true,
            onEnter: (batch) =>
              gsap.to(batch, { y: 0, opacity: 1, duration: 1.25, ease, stagger: 0.14, overwrite: true, clearProps: "transform,opacity" }),
          });
        });

        all("[data-parallax]").forEach((img) => {
          const frame = img.closest("[data-parallax-frame]") ?? img.parentElement?.parentElement;
          gsap.fromTo(
            img,
            { yPercent: -5, scale: 1.12 },
            { yPercent: 5, scale: 1.12, ease: "none", scrollTrigger: { trigger: frame ?? img, start: "top bottom", end: "bottom top", scrub: true } },
          );
        });

        all("[data-curtain]").forEach((frame) => {
          if (inView(frame)) return;
          const img = frame.querySelector("img");
          const tl = gsap.timeline({ scrollTrigger: { trigger: frame, start: "top 85%", end: "top 30%", scrub: 0.8 } });
          tl.fromTo(frame, { clipPath: "inset(18% 12% 18% 12%)" }, { clipPath: "inset(0% 0% 0% 0%)", ease: "none" }, 0);
          if (img) tl.fromTo(img, { scale: 1.25 }, { scale: 1, ease: "none" }, 0);
        });

        const footer = document.querySelector<HTMLElement>("[data-footer]");
        if (footer && !inView(footer)) {
          const tl = gsap.timeline({ scrollTrigger: { trigger: footer, start: "top 92%", once: true } });
          tl.from(all("[data-footer-line]", footer), { scaleX: 0, transformOrigin: "left center", duration: 1.6, ease: "power2.inOut" }, 0);
          tl.from(all("[data-footer-item]", footer), { y: 28, opacity: 0, duration: 1.1, ease, stagger: 0.12, clearProps: "transform,opacity" }, 0.2);
        }
      });

      // Pinned horizontal showcase: wide screens with motion only. Elsewhere it stays a native
      // swipeable row (scroll-snap), which needs no JS.
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        const undo: (() => void)[] = [];
        all("[data-showcase]").forEach((section) => {
          const viewport = section.querySelector<HTMLElement>("[data-showcase-viewport]");
          const track = section.querySelector<HTMLElement>("[data-showcase-track]");
          const progress = section.querySelector<HTMLElement>("[data-showcase-progress]");
          if (!viewport || !track) return;
          viewport.classList.add("is-pinned");
          const distance = () => Math.max(track.scrollWidth - viewport.clientWidth, 0);
          const tween = gsap.to(track, {
            x: () => -distance(),
            ease: "none",
            scrollTrigger: {
              trigger: section,
              start: "top top",
              end: () => `+=${distance()}`,
              pin: true,
              scrub: 1,
              invalidateOnRefresh: true,
              anticipatePin: 1,
            },
          });
          if (progress) gsap.fromTo(progress, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: section, start: "top top", end: () => `+=${distance()}`, scrub: 1 } });
          all("[data-showcase-item] img", track).forEach((img) => {
            gsap.fromTo(img, { scale: 1.14 }, {
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: img, containerAnimation: tween, start: "left right", end: "center center", scrub: true },
            });
          });
          // Keyboard: a focused card that is translated off-screen is scrolled into view.
          const onFocus = (e: FocusEvent) => {
            const item = (e.target as HTMLElement).closest<HTMLElement>("[data-showcase-item]");
            const st = tween.scrollTrigger;
            if (!item || !st || !distance()) return;
            const x = Math.min(Math.max(item.offsetLeft - (viewport.clientWidth - item.offsetWidth) / 2, 0), distance());
            window.scrollTo({ top: st.start + (x / distance()) * (st.end - st.start), behavior: "instant" });
          };
          track.addEventListener("focusin", onFocus);
          undo.push(() => {
            track.removeEventListener("focusin", onFocus);
            viewport.classList.remove("is-pinned");
          });
        });
        return () => undo.forEach((u) => u());
      });

      // Images load lazily and fonts settle after first paint: recompute positions once they do.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const refresh = () => {
        clearTimeout(timer);
        timer = setTimeout(() => ScrollTrigger.refresh(), 150);
      };
      document.fonts?.ready.then(refresh).catch(() => {});
      const pending = all<HTMLImageElement>("img").filter((i) => !i.complete);
      pending.forEach((i) => i.addEventListener("load", refresh, { once: true }));

      cleanup = () => {
        clearTimeout(timer);
        pending.forEach((i) => i.removeEventListener("load", refresh));
        mm.revert();
      };
    })().catch(() => {
      /* motion is decorative: if it cannot load, the page is already complete */
    });

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [pathname, search]);

  return null;
}
