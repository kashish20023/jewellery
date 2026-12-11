import React from "react";
import { Suspense } from "react";
import { getCataloguePage, LISTING_PAGE_SIZE } from "@/lib/catalogue";
import { listingFiltersFromParams } from "@/lib/listingFilters";
import { CollectionExperience } from "@/components/catalogue/CollectionExperience";
import { ListingBanner } from "@/components/catalogue/ListingBanner";
import { getCategory } from "@/lib/categories";
import { constructMetadata } from "@/lib/seo";

interface ShopPageProps {
  searchParams: Promise<Record<string, string | undefined>>;
}

export async function generateMetadata({ searchParams }: ShopPageProps) {
  const { category } = await searchParams;
  const cat = getCategory(category);

  if (cat) {
    return constructMetadata({
      title: cat.label,
      description: cat.description,
      path: `/shop?category=${cat.slug}`,
      ogImage: cat.bannerImageUrl,
    });
  }

  return constructMetadata({
    title: "Shop All Jewellery",
    description:
      "Every Chudiwalas piece in one place. Filter by category, budget, metal colour, purity and availability. Ready-to-ship and made-to-order polki, jadau and solitaires from our Jaipur workshop.",
    path: "/shop",
  });
}

export const dynamic = "force-dynamic";

export default async function ShopPage({ searchParams }: ShopPageProps) {
  const sParams = await searchParams;
  const cat = getCategory(sParams.category);

  // The page renders only the first twelve pieces; CollectionExperience loads
  // the rest from /api/products as the visitor scrolls. The filters come from
  // the URL, so the first page is already the filtered first page and the
  // banner's count is the filtered total.
  const page = await getCataloguePage({
    filters: listingFiltersFromParams({ get: (k) => sParams[k] ?? null }),
    offset: 0,
    limit: LISTING_PAGE_SIZE,
  });

  const collection = {
    id: cat?.slug ?? "all",
    slug: cat?.slug ?? "all",
    title: cat?.label ?? "All jewellery",
    description: cat?.description ?? "Every piece from the Jaipur workshop.",
    bannerImageUrl: cat?.bannerImageUrl ?? null,
    productCount: page.total,
  };

  return (
    <div>
      <ListingBanner
        title={collection.title}
        description={
          cat
            ? cat.description
            : "Hallmarked, certified and priced at the workshop. Use the filters to narrow by category, budget, metal colour, purity or what ships now."
        }
        imageUrl={cat?.bannerImageUrl ?? null}
        meta={`${page.total} ${page.total === 1 ? "piece" : "pieces"}`}
        priority
      />

      <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
        <Suspense fallback={<div className="py-16 text-center text-sm text-charcoal-500">Loading pieces…</div>}>
          <CollectionExperience
            collection={collection}
            initialProducts={page.products}
            initialTotal={page.total}
            productBasePath="/products"
          />
        </Suspense>
      </div>
    </div>
  );
}
