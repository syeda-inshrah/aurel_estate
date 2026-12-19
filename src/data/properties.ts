/**
 * Authoritative seed catalogue for the Aurel Estates demo.
 *
 * Every home, price and attribute here is FICTIONAL and illustrative. There are
 * no real addresses, MLS ids, coordinates or availability. Pages, the concierge
 * matcher and the database seed all read from this single module.
 */

import type { LifestyleTag } from "@/lib/domain/lifestyle";

export const PROPERTY_TYPES = ["House", "Condo", "Townhouse"] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

export const CITIES = ["Austin", "Dallas", "Fort Worth", "Houston", "San Antonio"] as const;
export type City = (typeof CITIES)[number];

export interface PropertyImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface Property {
  id: string;
  slug: string;
  name: string;
  city: City;
  type: PropertyType;
  priceUsd: number;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  summary: string;
  description: string[];
  amenities: string[];
  /** Lifestyle tags, each supported by this listing's own amenities or description. */
  lifestyle: LifestyleTag[];
  images: PropertyImage[];
  featured: boolean;
  /** Lower number = shown earlier in the default "featured" sort. */
  featuredRank: number;
  availability: "Demo listing";
}

/** Supplied AI-generated concept images (see IMAGE_ASSETS.md): 1448×1086, 4:3. */
const img = (slug: string, view: "exterior" | "interior", alt: string): PropertyImage => ({
  src: `/images/properties/${slug}-${view}.webp`,
  alt,
  width: 1448,
  height: 1086,
});

export const PROPERTIES: readonly Property[] = Object.freeze([
  {
    id: "AE-001",
    slug: "ivory-residence",
    name: "The Ivory Residence",
    city: "Dallas",
    type: "House",
    priceUsd: 875000,
    bedrooms: 4,
    bathrooms: 3,
    areaSqft: 3100,
    summary: "A pale travertine facade, black-framed glazing and a landscaped terrace beneath a mature live oak.",
    description: [
      "A contemporary two-storey home in warm travertine, its tall black-framed windows opening the living spaces to a terraced garden and a broad stone patio.",
      "Inside, a double-height living room gathers around a stone fireplace, with steel-framed glass framing the oak canopy outside. Four bedrooms sit in a quieter wing.",
    ],
    amenities: ["Double-height living room", "Stone fireplace", "Black-framed glazing", "Terraced stone patio", "Primary suite with walk-in wardrobe", "Mature live oak"],
    lifestyle: ["outdoor-living", "garden", "entertaining", "fireplace"],
    images: [
      img("ivory-residence", "exterior", "Two-storey travertine house with tall black-framed windows, a stone terrace with outdoor seating and a large live oak, in late-afternoon light"),
      img("ivory-residence", "interior", "Double-height living room with a stone fireplace, cream sofas and floor-to-ceiling steel-framed windows looking onto trees"),
    ],
    featured: true,
    featuredRank: 2,
    availability: "Demo listing",
  },
  {
    id: "AE-002",
    slug: "skyline-penthouse",
    name: "The Skyline Penthouse",
    city: "Austin",
    type: "Condo",
    priceUsd: 1150000,
    bedrooms: 3,
    bathrooms: 3,
    areaSqft: 2400,
    summary: "Panoramic skyline views, open-plan living and a private terrace above the river.",
    description: [
      "A top-floor residence where a continuous wall of glass turns the skyline and the river into the backdrop for open-plan living, dining and kitchen spaces.",
      "A private terrace with lounge seating and an outdoor dining table extends the living room outdoors, with uninterrupted views across the city.",
    ],
    amenities: ["Panoramic glazing", "Private terrace with outdoor dining", "Open-plan living and dining", "Timber-lined ceilings", "Three en-suite bedrooms", "Secure parking for two"],
    lifestyle: ["views", "outdoor-living", "city-living", "entertaining", "low-maintenance"],
    images: [
      img("skyline-penthouse", "exterior", "Penthouse terrace with lounge seating and a dining table overlooking a city skyline and a river under a clear sky"),
      img("skyline-penthouse", "interior", "Open-plan penthouse living room with a timber ceiling, cream sofas and full-height windows facing the city skyline"),
    ],
    featured: true,
    featuredRank: 1,
    availability: "Demo listing",
  },
  {
    id: "AE-003",
    slug: "oakwood-retreat",
    name: "Oakwood Retreat",
    city: "Houston",
    type: "House",
    priceUsd: 645000,
    bedrooms: 3,
    bathrooms: 2,
    areaSqft: 2280,
    summary: "A warm modern home of stone and timber, set in a shaded garden beneath heritage oaks.",
    description: [
      "Limestone walls, cedar cladding and a low, sheltering roof keep this single-storey home cool and calm, set back along a garden path under heritage oaks.",
      "The living room pairs a stone fireplace and exposed timber beams with a wall of glass onto the trees. A dedicated study sits apart from the main living areas.",
    ],
    amenities: ["Dedicated study", "Heritage oak garden", "Stone fireplace", "Exposed timber beams", "Covered entry", "Walk-in pantry"],
    lifestyle: ["home-office", "garden", "fireplace"],
    images: [
      img("oakwood-retreat", "exterior", "Single-storey stone and cedar house with large windows, a garden path and lawn beneath sprawling oak trees"),
      img("oakwood-retreat", "interior", "Living room with a stone fireplace, timber ceiling beams, cream sofa and a wall of glass looking onto oak trees"),
    ],
    featured: false,
    featuredRank: 5,
    availability: "Demo listing",
  },
  {
    id: "AE-004",
    slug: "terrace-house",
    name: "The Terrace House",
    city: "Fort Worth",
    type: "Townhouse",
    priceUsd: 495000,
    bedrooms: 3,
    bathrooms: 3,
    areaSqft: 1920,
    summary: "Refined pale-brick architecture, tall steel windows and a rooftop terrace above the city.",
    description: [
      "A three-storey townhouse in pale brick, with tall steel-framed windows that bring daylight deep into compact, carefully planned rooms.",
      "A pergola-covered rooftop terrace with planters is the reward: an outdoor room for evenings with views towards the city.",
    ],
    amenities: ["Rooftop terrace with pergola", "Three bathrooms", "Steel-framed windows", "Open-tread staircase", "Oak floors", "Walkable location"],
    lifestyle: ["outdoor-living", "views", "city-living", "low-maintenance"],
    images: [
      img("terrace-house", "exterior", "Narrow three-storey pale-brick townhouse with tall black-framed windows and a planted rooftop terrace, with city towers beyond"),
      img("terrace-house", "interior", "Townhouse living room with a pale brick wall, open-tread staircase, oak floors and a tall steel-framed window"),
    ],
    featured: false,
    featuredRank: 6,
    availability: "Demo listing",
  },
  {
    id: "AE-005",
    slug: "cedar-courtyard",
    name: "Cedar Courtyard",
    city: "San Antonio",
    type: "House",
    priceUsd: 725000,
    bedrooms: 4,
    bathrooms: 3,
    areaSqft: 2850,
    summary: "Courtyard-centred architecture in limestone and cedar, with flexible rooms.",
    description: [
      "Rooms wrap a shaded courtyard beneath a cedar pergola, so almost every space has light from two sides and a view onto agave, olive and native planting.",
      "Inside, an arched fireplace, cedar beams and travertine floors set a warm, calm tone. Two of the four bedrooms are designed to double as a studio or guest suite.",
    ],
    amenities: ["Central courtyard with cedar pergola", "Limestone and cedar finishes", "Arched fireplace", "Flexible studio or guest rooms", "Outdoor lounge", "Native, drought-tolerant planting"],
    lifestyle: ["outdoor-living", "garden", "entertaining", "fireplace", "guest-space", "home-office"],
    images: [
      img("cedar-courtyard", "exterior", "Limestone and cedar house with a timber pergola over a shaded courtyard lounge, framed by agave and terracotta planters"),
      img("cedar-courtyard", "interior", "Living room with an arched plaster fireplace, cedar ceiling beams, leather chairs and tall windows onto a courtyard"),
    ],
    featured: false,
    featuredRank: 4,
    availability: "Demo listing",
  },
  {
    id: "AE-006",
    slug: "lakeview-villa",
    name: "Lakeview Villa",
    city: "Austin",
    type: "House",
    priceUsd: 1590000,
    bedrooms: 5,
    bathrooms: 4,
    areaSqft: 4200,
    summary: "Expansive glazing, a stone terrace and an infinity pool overlooking the lake and hills.",
    description: [
      "A long, low villa of stone and glass set on a hillside, where an infinity-edge pool and stone terrace look out across the lake to the hills beyond.",
      "Walls of glass slide open to join the living spaces to the terrace, so sunsets over the water become part of the room. Five bedrooms complete the home.",
    ],
    amenities: ["Infinity-edge pool", "Stone terrace", "Sliding glass walls", "Lake and hill views", "Stone fireplace", "Five bedrooms"],
    lifestyle: ["pool", "views", "waterfront", "outdoor-living", "entertaining", "fireplace"],
    images: [
      img("lakeview-villa", "exterior", "Stone and glass villa with an infinity pool on a hillside terrace overlooking a lake and wooded hills at sunset"),
      img("lakeview-villa", "interior", "Open living room with a stone fireplace, timber ceiling and sliding glass walls opening to a terrace and the lake at sunset"),
    ],
    featured: true,
    featuredRank: 3,
    availability: "Demo listing",
  },
]);

export const PROPERTY_IDS = PROPERTIES.map((p) => p.id) as readonly string[];

export function getPropertyBySlug(slug: string): Property | undefined {
  return PROPERTIES.find((p) => p.slug === slug);
}

export function getPropertyById(id: string): Property | undefined {
  return PROPERTIES.find((p) => p.id === id);
}

export function getFeaturedProperties(): Property[] {
  return PROPERTIES.filter((p) => p.featured).sort((a, b) => a.featuredRank - b.featuredRank);
}

/** Homes most similar to the given one: same city first, then closest price. */
export function getRelatedProperties(property: Property, limit = 3): Property[] {
  return PROPERTIES.filter((p) => p.id !== property.id)
    .map((p) => ({
      p,
      score: (p.city === property.city ? 0 : 1) * 1e9 + Math.abs(p.priceUsd - property.priceUsd),
    }))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((x) => x.p);
}

export const HERO_IMAGE: PropertyImage = {
  src: "/images/hero/hero-estate.webp",
  alt: "Travertine estate with stone arches and tall steel-framed windows at golden hour, with a reflecting pool, lawn and live oaks",
  width: 1672,
  height: 941,
};

export const ABOUT_IMAGE: PropertyImage = {
  src: "/images/about/about-estates.webp",
  alt: "Arched travertine entry hall with a potted olive tree, a walnut console and an open doorway onto a garden",
  width: 1448,
  height: 1086,
};

export const LOGO = { src: "/images/brand/aurel-logo.png", width: 1254, height: 1254, alt: "Aurel Estates" } as const;
