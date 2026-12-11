import { describe, it, expect } from "vitest";
import { GET } from "@/app/api/products/route";
import { NextRequest } from "next/server";
import { LISTING_PAGE_SIZE, LISTING_PAGE_LIMIT } from "@/lib/listingFilters";

function createGetRequest(query: string = ""): NextRequest {
  return new NextRequest(`http://localhost:3000/api/products${query ? `?${query}` : ""}`);
}

describe("Paginated Public Catalogue API (/api/products)", () => {
  it("serves the first page with LISTING_PAGE_SIZE as the default limit", async () => {
    const res = await GET(createGetRequest());
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.offset).toBe(0);
    expect(data.limit).toBe(LISTING_PAGE_SIZE);
    expect(data.products.length).toBeLessThanOrEqual(LISTING_PAGE_SIZE);
    expect(data.total).toBeGreaterThan(0);
    expect(data.hasMore).toBe(data.total > data.products.length);
  });

  it("pages without overlap: offset slices are disjoint and ordered the same on repeat", async () => {
    const first = await (await GET(createGetRequest("offset=0&limit=5"))).json();
    const second = await (await GET(createGetRequest("offset=5&limit=5"))).json();
    const firstIds = new Set(first.products.map((p: { id: string }) => p.id));
    for (const p of second.products) {
      expect(firstIds.has(p.id)).toBe(false);
    }
    const repeat = await (await GET(createGetRequest("offset=0&limit=5"))).json();
    expect(repeat.products.map((p: { id: string }) => p.id)).toEqual(
      first.products.map((p: { id: string }) => p.id)
    );
  });

  it("clamps a greedy limit and swallows malformed numbers", async () => {
    const greedy = await (await GET(createGetRequest("limit=100000"))).json();
    expect(greedy.limit).toBe(LISTING_PAGE_LIMIT);

    const garbage = await (await GET(createGetRequest("offset=banana&limit=banana"))).json();
    expect(garbage.offset).toBe(0);
    expect(garbage.limit).toBe(LISTING_PAGE_SIZE);
  });

  it("applies listing filters server-side so every returned piece matches", async () => {
    const data = await (await GET(createGetRequest("availability=ready&limit=48"))).json();
    expect(data.products.length).toBeGreaterThan(0);
    for (const p of data.products) {
      expect(
        p.variants.some((v: { isReadyToShip: boolean }) => v.isReadyToShip)
      ).toBe(true);
    }
  });

  it("scopes to a collection when one is named", async () => {
    const data = await (await GET(createGetRequest("collection=royal-polki-heritage&limit=48"))).json();
    expect(data.products.length).toBeGreaterThan(0);
    expect(data.total).toBe(data.products.length);
  });

  it("never leaks a non-public price into the paginated payload", async () => {
    const data = await (await GET(createGetRequest("limit=48"))).json();

    const onRequest = data.products.find(
      (p: { slug: string }) => p.slug === "royal-nizam-basra-pearl-diamond-necklace"
    );
    expect(onRequest).toBeDefined();
    expect(onRequest.defaultVariant.formattedPrice).toMatch(/request/i);

    // Page-wide invariant, not just the one fixture: any piece whose policy
    // withholds the price must arrive with every variant price redacted.
    let redacted = 0;
    for (const p of data.products) {
      for (const v of p.variants) {
        if (v.policy.priceVisibility !== "PUBLIC") {
          expect(v.pricePaise).toBeNull();
          redacted++;
        }
      }
    }
    expect(redacted).toBeGreaterThan(0);
  });
});
