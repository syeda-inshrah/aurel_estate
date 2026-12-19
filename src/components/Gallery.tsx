"use client";

import Image from "next/image";
import { useState } from "react";
import { ResponsiveImage } from "./ResponsiveImage";
import type { PropertyImage } from "@/data/properties";

/** Primary image with selectable thumbnails; images cross-fade on change. */
export function Gallery({ images, name }: { images: PropertyImage[]; name: string }) {
  const [active, setActive] = useState(0);
  return (
    <div>
      <div className="relative aspect-[4/3] overflow-hidden bg-ivory-deep">
        {images.map((img, i) => (
          <ResponsiveImage
            key={img.src}
            src={img.src}
            alt={img.alt}
            eager={i === 0}
            sizes="(min-width: 1280px) 820px, (min-width: 1024px) 64vw, 100vw"
            className={`object-cover transition-opacity duration-700 ${i === active ? "opacity-100" : "opacity-0"}`}
            hidden={i !== active}
          />
        ))}
        <p className="absolute bottom-2 right-3 bg-forest/75 px-2 py-0.5 text-xs text-ivory">AI-generated concept image</p>
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-3" role="group" aria-label={`${name} images`}>
          {images.map((img, i) => (
            <button
              key={img.src}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={i === active}
              className={`relative aspect-[4/3] w-24 overflow-hidden border-2 sm:w-28 ${i === active ? "border-forest" : "border-transparent opacity-75 hover:opacity-100"}`}
            >
              <span className="sr-only">Show image {i + 1} of {images.length}: {img.src.includes("interior") ? "interior" : "exterior"}</span>
              <Image src={img.src} alt="" fill sizes="112px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
