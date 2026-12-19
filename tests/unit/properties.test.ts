import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ABOUT_IMAGE, getPropertyBySlug, getRelatedProperties, HERO_IMAGE, LOGO, PROPERTIES } from "@/data/properties";

describe("seed catalogue", () => {
  it("has exactly the six specified homes with stable ids and slugs", () => {
    expect(PROPERTIES.map((p) => [p.id, p.slug, p.city, p.type, p.priceUsd, p.bedrooms, p.bathrooms, p.areaSqft])).toEqual([
      ["AE-001", "ivory-residence", "Dallas", "House", 875000, 4, 3, 3100],
      ["AE-002", "skyline-penthouse", "Austin", "Condo", 1150000, 3, 3, 2400],
      ["AE-003", "oakwood-retreat", "Houston", "House", 645000, 3, 2, 2280],
      ["AE-004", "terrace-house", "Fort Worth", "Townhouse", 495000, 3, 3, 1920],
      ["AE-005", "cedar-courtyard", "San Antonio", "House", 725000, 4, 3, 2850],
      ["AE-006", "lakeview-villa", "Austin", "House", 1590000, 5, 4, 4200],
    ]);
  });
  it("labels every home as a demo listing with alt text on each image", () => {
    for (const p of PROPERTIES) {
      expect(p.availability).toBe("Demo listing");
      expect(p.images.length).toBeGreaterThanOrEqual(1);
      for (const img of p.images) expect(img.alt.length).toBeGreaterThan(20);
    }
  });
  it("is immutable", () => {
    expect(Object.isFrozen(PROPERTIES)).toBe(true);
  });
  it("finds by slug and excludes the current home from related homes", () => {
    const p = getPropertyBySlug("skyline-penthouse")!;
    const related = getRelatedProperties(p);
    expect(related).toHaveLength(3);
    expect(related.map((r) => r.id)).not.toContain(p.id);
    expect(related[0].city).toBe("Austin");
    expect(getPropertyBySlug("nope")).toBeUndefined();
  });
});

describe("supplied image assets (IMAGE_ASSETS.md)", () => {
  const root = path.join(process.cwd(), "public");
  const listed = [...readFileSync(path.join(process.cwd(), "IMAGE_ASSETS.md"), "utf8").matchAll(/`(\/images\/[^`]+)` — (\d+)x(\d+)/g)];

  it("the asset guide lists 15 files and every one is present with its stated pixel size", async () => {
    expect(listed).toHaveLength(15);
    for (const [, rel, w, h] of listed) {
      const meta = await sharp(path.join(root, rel)).metadata();
      expect([rel, meta.width, meta.height]).toEqual([rel, Number(w), Number(h)]);
    }
  });

  it("each listing uses its own exterior then interior image, with the true dimensions", async () => {
    for (const p of PROPERTIES) {
      expect(p.images.map((i) => i.src)).toEqual([
        `/images/properties/${p.slug}-exterior.webp`,
        `/images/properties/${p.slug}-interior.webp`,
      ]);
      for (const img of p.images) {
        const meta = await sharp(path.join(root, img.src)).metadata();
        expect([img.src, img.width, img.height]).toEqual([img.src, meta.width, meta.height]);
      }
    }
  });

  it("hero, about image and logo point at the supplied files with their true dimensions", async () => {
    for (const img of [HERO_IMAGE, ABOUT_IMAGE, LOGO]) {
      const meta = await sharp(path.join(root, img.src)).metadata();
      expect([img.src, img.width, img.height]).toEqual([img.src, meta.width, meta.height]);
    }
    expect(HERO_IMAGE.src).toBe("/images/hero/hero-estate.webp");
    expect(ABOUT_IMAGE.src).toBe("/images/about/about-estates.webp");
    expect(LOGO.src).toBe("/images/brand/aurel-logo.png");
  });
});
