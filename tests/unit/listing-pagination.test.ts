import { describe, it, expect } from "vitest";
import { getCataloguePage } from "@/lib/catalogue";
import {
  filterListingEntries,
  listingFiltersFromParams,
  listingFiltersToParams,
  LISTING_PAGE_SIZE,
  LISTING_PAGE_LIMIT,
} from "@/lib/listingFilters";
import { FIXTURE_PRODUCTS } from "@/lib/fixtures/products";
import { toPublicProductDto } from "@/lib/dto/product";

/**
 * The suites run with the database port closed (tests/setup.ts), so every
 * query falls through to the deterministic fixtures — which is exactly the
 * property pagination needs anyway: the same request twice must see the same
 * order, or offsets would skip and repeat pieces.
 */
const DEFAULT = listingFiltersFromParams({ get: () => null });

describe("Catalogue pagination (getCataloguePage / listingFilters)", () => {
  it("serves LISTING_PAGE_SIZE pieces by default and reports the true total", async () => {
    const page = await getCataloguePage({ filters: DEFAULT });
    const all = await getCataloguePage({ filters: DEFAULT, limit: LISTING_PAGE_LIMIT });
    expect(page.products.length).toBe(Math.min(LISTING_PAGE_SIZE, all.total));
    expect(page.total).toBe(all.total);
    expect(page.hasMore).toBe(all.total > page.products.length);
  });

  it("walks the catalogue in non-overlapping, exhaustive pages", async () => {
    const limit = 4;
    const seen = new Map<string, number>();
    let offset = 0;
    let total = Infinity;
    let guard = 0;
    while (offset < total && guard++ < 20) {
      const page = await getCataloguePage({ filters: DEFAULT, offset, limit });
      total = page.total;
      expect(page.products.length).toBeLessThanOrEqual(limit);
      for (const p of page.products) {
        seen.set(p.id, (seen.get(p.id) ?? 0) + 1);
      }
      expect(page.hasMore).toBe(offset + page.products.length < total);
      offset += page.products.length;
      if (page.products.length === 0) break;
    }
    // Every piece exactly once: no duplicates across pages, none skipped.
    expect(seen.size).toBe(total);
    for (const count of seen.values()) expect(count).toBe(1);
  });

  it("returns the same slice for the same offset twice (deterministic order)", async () => {
    const a = await getCataloguePage({ filters: DEFAULT, offset: 4, limit: 4 });
    const b = await getCataloguePage({ filters: DEFAULT, offset: 4, limit: 4 });
    expect(a.products.map((p) => p.id)).toEqual(b.products.map((p) => p.id));
  });

  it("clamps hostile limits and offsets instead of serving the whole catalogue", async () => {
    const greedy = await getCataloguePage({ filters: DEFAULT, limit: 10_000 });
    expect(greedy.limit).toBe(LISTING_PAGE_LIMIT);

    const negative = await getCataloguePage({ filters: DEFAULT, offset: -5, limit: 0 });
    expect(negative.offset).toBe(0);
    expect(negative.limit).toBeGreaterThanOrEqual(1);

    const beyond = await getCataloguePage({ filters: DEFAULT, offset: 9_999 });
    expect(beyond.products).toEqual([]);
    expect(beyond.hasMore).toBe(false);
  });

  it("applies the filters before slicing, so total describes the filtered set", async () => {
    const filters = listingFiltersFromParams({
      get: (k) => (k === "availability" ? "ready" : null),
    });
    const page = await getCataloguePage({ filters, limit: LISTING_PAGE_LIMIT });
    expect(page.total).toBeLessThan((await getCataloguePage({ filters: DEFAULT })).total);
    for (const p of page.products) {
      expect(p.variants.some((v) => v.isReadyToShip)).toBe(true);
    }
  });

  it("sorts price_asc pages so later pages never undercut earlier ones", async () => {
    const filters = listingFiltersFromParams({ get: (k) => (k === "sort" ? "price_asc" : null) });
    const first = await getCataloguePage({ filters, offset: 0, limit: 4 });
    const second = await getCataloguePage({ filters, offset: 4, limit: 4 });
    const prices = [...first.products, ...second.products]
      .map((p) => (p.defaultVariant.pricePaise ? BigInt(p.defaultVariant.pricePaise) : null))
      .filter((v): v is bigint => v !== null);
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i] >= prices[i - 1]).toBe(true);
    }
  });

  it("round-trips the filter state through URL parameters unchanged", () => {
    const state = listingFiltersFromParams({
      get: (k) =>
        ({ inStock: "true", category: "rings", price: "above-1l", metal: "rose-gold", purity: "18k", availability: "ready", sort: "price_desc", q: "polki" })[k] ?? null,
    });
    const back = listingFiltersFromParams(listingFiltersToParams(state));
    expect(back).toEqual(state);
  });

  it("shares one pipeline: a page is exactly the client filter's slice", async () => {
    const products = FIXTURE_PRODUCTS.map((p) => toPublicProductDto(p));
    const entries = filterListingEntries(products, DEFAULT);
    const page = await getCataloguePage({ filters: DEFAULT, offset: 2, limit: 3 });
    expect(page.products.map((p) => p.slug)).toEqual(entries.slice(2, 5).map((e) => e.product.slug));
  });
});
