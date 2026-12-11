import { PublicProductDto, PublicVariantDto } from "@/lib/types";
import { cardPrice, isPublicEligible } from "@/lib/variants";

/**
 * The listing filter pipeline, shared verbatim by both sides of the paginated
 * catalogue:
 *
 *   - the server (`getCataloguePage` and `/api/products`) runs it over the
 *     whole catalogue and slices the result into pages, and
 *   - `CollectionExperience` runs it over the pages it has loaded to pick the
 *     variant and price each card shows.
 *
 * It lives in one module because pagination only works if the two agree on
 * exactly which products match and in exactly which order. The moment the
 * client filters even slightly differently from the server, an offset no
 * longer means the same thing on both sides and pages start skipping or
 * repeating pieces. Before pagination this logic sat inline in
 * CollectionExperience; it moved here unchanged.
 */

/** Pieces per page on the storefront listings; the first paint shows one page. */
export const LISTING_PAGE_SIZE = 12;

/** The most a single `/api/products` request may ask for. */
export const LISTING_PAGE_LIMIT = 48;

/** URL `metal` values → the `metalColour` label stored on a variant. */
export const COLOUR_PARAM: Record<string, string> = {
  "yellow-gold": "Yellow Gold",
  "rose-gold": "Rose Gold",
  "white-gold": "White Gold",
  platinum: "Platinum",
};

/** Mirrors the listing's URL parameters, with "all" meaning unfiltered. */
export interface ListingFilterState {
  inStockOnly: boolean;
  category: string;
  priceRange: string;
  colour: string;
  purity: string;
  availability: string;
  sort: string;
  query: string;
}

/**
 * Reads the filter state out of URL-style parameters. Works for both
 * `URLSearchParams` (client) and a page's awaited `searchParams` object
 * (server) through the one-method shape.
 */
export function listingFiltersFromParams(params: {
  get(key: string): string | null | undefined;
}): ListingFilterState {
  return {
    inStockOnly: params.get("inStock") === "true",
    category: params.get("category") || "all",
    priceRange: params.get("price") || "all",
    colour: params.get("metal") || "all",
    purity: params.get("purity") || "all",
    availability: params.get("availability") || "all",
    sort: params.get("sort") || "featured",
    query: params.get("q") || "",
  };
}

/** The inverse: the query string the client sends to `/api/products`. */
export function listingFiltersToParams(f: ListingFilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (f.inStockOnly) params.set("inStock", "true");
  if (f.category !== "all") params.set("category", f.category);
  if (f.priceRange !== "all") params.set("price", f.priceRange);
  if (f.colour !== "all") params.set("metal", f.colour);
  if (f.purity !== "all") params.set("purity", f.purity);
  if (f.availability !== "all") params.set("availability", f.availability);
  if (f.sort !== "featured") params.set("sort", f.sort);
  if (f.query.trim()) params.set("q", f.query.trim());
  return params;
}

export interface ListingEntry {
  product: PublicProductDto;
  /** The variants that satisfy every variant-level filter at once. */
  matches: PublicVariantDto[];
  price: ReturnType<typeof cardPrice>;
}

/**
 * Per-variant matching: every variant-level filter (availability, stock,
 * colour, purity, price band) must be satisfied by the SAME eligible variant.
 * The card then prices from those matching variants, so counts, "From ₹…"
 * and sorting all agree with the filters.
 */
function matchingVariants(p: PublicProductDto, f: ListingFilterState): PublicVariantDto[] {
  return p.variants.filter((v) => {
    if (f.inStockOnly && !(v.stockQuantity > 0 || v.isMadeToOrder)) return false;
    if (f.availability === "ready" && !v.isReadyToShip) return false;
    if (f.availability === "made-to-order" && !v.isMadeToOrder) return false;
    if (f.colour !== "all" && v.metalColour !== (COLOUR_PARAM[f.colour] || "")) return false;
    if (f.purity !== "all" && v.purityLabel !== f.purity.toUpperCase()) return false;
    if (f.priceRange !== "all") {
      // A price band can only be matched by a public price; ON_REQUEST pieces never leak into a band.
      if (!isPublicEligible(v)) return false;
      const inr = Number(BigInt(v.pricePaise!)) / 100;
      if (f.priceRange === "under-50k" && !(inr > 0 && inr < 50000)) return false;
      if (f.priceRange === "50k-1l" && !(inr >= 50000 && inr <= 100000)) return false;
      if (f.priceRange === "above-1l" && !(inr > 100000)) return false;
    }
    return true;
  });
}

function matchesCategory(p: PublicProductDto, f: ListingFilterState): boolean {
  if (f.category === "all") return true;
  if (p.category) return p.category === f.category;
  // Legacy pieces without a category fall back to title heuristics.
  const t = p.title.toLowerCase();
  if (f.category === "rings") return t.includes("ring") || t.includes("band");
  if (f.category === "chokers") return t.includes("choker");
  if (f.category === "necklaces") return t.includes("necklace") || t.includes("pendant");
  if (f.category === "earrings") return t.includes("earring") || t.includes("jhumka") || t.includes("drop");
  if (f.category === "bracelets") return t.includes("bracelet") || t.includes("kada");
  return true;
}

function matchesQuery(p: PublicProductDto, f: ListingFilterState): boolean {
  const q = f.query.trim().toLowerCase();
  if (!q) return true;
  return (
    p.title.toLowerCase().includes(q) ||
    p.skuGroup.toLowerCase().includes(q) ||
    (p.category || "").toLowerCase().includes(q) ||
    p.variants.some((v) => v.sku.toLowerCase().includes(q))
  );
}

/**
 * Filters and orders the catalogue for a listing. The input order is the
 * deterministic base order (the catalogue query sorts newest first with an id
 * tie-break), and every sort here is a stable reordering of it, so the same
 * offset always lands on the same piece.
 */
export function filterListingEntries(
  products: PublicProductDto[],
  f: ListingFilterState
): ListingEntry[] {
  const entries = products
    .filter((p) => matchesCategory(p, f) && matchesQuery(p, f))
    .map((p) => ({ product: p, matches: matchingVariants(p, f) }))
    .filter((e) => e.matches.length > 0)
    .map((e) => ({ ...e, price: cardPrice(e.product, e.matches) }));

  const paise = (e: ListingEntry) => (e.price.variant.pricePaise ? BigInt(e.price.variant.pricePaise) : null);
  if (f.sort === "price_asc" || f.sort === "price_desc") {
    entries.sort((a, b) => {
      const pa = paise(a);
      const pb = paise(b);
      if (pa === null && pb === null) return 0;
      if (pa === null) return 1; // price on request always last
      if (pb === null) return -1;
      const cmp = pa < pb ? -1 : pa > pb ? 1 : 0;
      return f.sort === "price_asc" ? cmp : -cmp;
    });
  } else if (f.sort === "newest") {
    entries.sort((a, b) => Number(b.product.isNewArrival) - Number(a.product.isNewArrival));
  } else {
    // "Featured": bestsellers lead, as on the homepage; stable otherwise.
    entries.sort((a, b) => Number(b.product.isBestSeller) - Number(a.product.isBestSeller));
  }
  return entries;
}
