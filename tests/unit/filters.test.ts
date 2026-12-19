import { describe, expect, it } from "vitest";
import { PROPERTIES } from "@/data/properties";
import { applyFilters, DEFAULT_FILTERS, filtersToSearchParams, parseFilters } from "@/lib/domain/filters";

const ids = (f: Parameters<typeof applyFilters>[1]) => applyFilters(PROPERTIES, f).map((p) => p.id);

describe("parseFilters", () => {
  it("returns defaults for empty input", () => {
    expect(parseFilters({})).toEqual(DEFAULT_FILTERS);
  });
  it("accepts valid values case-insensitively", () => {
    expect(parseFilters({ city: "austin", type: "condo", maxPrice: "1200000", minBeds: "3", sort: "price-asc" })).toMatchObject({
      city: "Austin", type: "Condo", maxPrice: 1200000, minBeds: 3, sort: "price-asc",
    });
    expect(parseFilters(new URLSearchParams("city=fort-worth")).city).toBe("Fort Worth");
  });
  it("drops malformed values safely", () => {
    const f = parseFilters({ city: "Atlantis", type: "castle", maxPrice: "-5", minBeds: "abc", sort: "random", q: "x".repeat(500) });
    expect(f).toMatchObject({ city: "all", type: "all", maxPrice: null, minBeds: null, sort: "featured" });
    expect(f.q.length).toBe(60);
    expect(parseFilters({ maxPrice: "1e9" }).maxPrice).toBeNull();
    expect(parseFilters({ maxPrice: ["500000", "x"] }).maxPrice).toBe(500000);
  });
  it("round-trips through search params", () => {
    const f = parseFilters({ city: "Dallas", minBeds: "4", q: "patio" });
    expect(parseFilters(filtersToSearchParams(f))).toEqual(f);
    expect(filtersToSearchParams(DEFAULT_FILTERS).toString()).toBe("");
  });
});

describe("applyFilters", () => {
  it("default featured sort returns all six", () => {
    expect(ids(DEFAULT_FILTERS)).toEqual(["AE-002", "AE-001", "AE-006", "AE-005", "AE-003", "AE-004"]);
  });
  it("combines filters with AND logic", () => {
    expect(ids({ ...DEFAULT_FILTERS, city: "Austin", maxPrice: 1200000, minBeds: 3 })).toEqual(["AE-002"]);
    expect(ids({ ...DEFAULT_FILTERS, type: "House", minBeds: 4 }).sort()).toEqual(["AE-001", "AE-005", "AE-006"]);
  });
  it("sorts by price both ways", () => {
    expect(ids({ ...DEFAULT_FILTERS, sort: "price-asc" })[0]).toBe("AE-004");
    expect(ids({ ...DEFAULT_FILTERS, sort: "price-desc" })[0]).toBe("AE-006");
  });
  it("text search matches amenities and requires every term", () => {
    expect(ids({ ...DEFAULT_FILTERS, q: "rooftop" })).toEqual(["AE-004"]);
    expect(ids({ ...DEFAULT_FILTERS, q: "pool austin" })).toEqual(["AE-006"]);
    expect(ids({ ...DEFAULT_FILTERS, q: "pool dallas" })).toEqual([]);
  });
  it("returns an empty list when nothing matches", () => {
    expect(ids({ ...DEFAULT_FILTERS, maxPrice: 100000 })).toEqual([]);
  });
});
