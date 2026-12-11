import { NextRequest, NextResponse } from "next/server";
import { getCataloguePage } from "@/lib/catalogue";
import { listingFiltersFromParams } from "@/lib/listingFilters";

export const dynamic = "force-dynamic";

/**
 * Paginated public catalogue: the endpoint the listing grids scroll against.
 *
 * `GET /api/products?offset=12&limit=12` plus the same filter parameters the
 * listing pages carry in their URLs (`category`, `collection`, `metal`,
 * `purity`, `price`, `availability`, `inStock`, `sort`, `q`). The server page
 * renders the first page itself; this route serves every page after it, and a
 * filter change simply restarts at offset 0.
 *
 * Everything returned has passed `toPublicProductDto`, so ON_REQUEST pieces
 * arrive price-redacted and internal cost fields never exist in the payload.
 * `getCataloguePage` clamps `limit` and `offset`, so a hostile query string
 * cannot ask for the catalogue in one gulp or an offset that bypasses the cap.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;

  const filters = listingFiltersFromParams(sp);
  const collectionSlug = sp.get("collection")?.trim() || undefined;
  const offset = Number.parseInt(sp.get("offset") || "0", 10);
  const limit = Number.parseInt(sp.get("limit") || "", 10);

  const page = await getCataloguePage({
    collectionSlug,
    filters,
    offset: Number.isFinite(offset) ? offset : 0,
    limit: Number.isFinite(limit) ? limit : undefined,
  });

  return NextResponse.json({ success: true, ...page });
}
