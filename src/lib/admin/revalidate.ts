import { revalidatePath, revalidateTag } from "next/cache";
import { NAV_CATEGORIES_TAG, NAV_COLLECTIONS_TAG } from "@/lib/navigation";

/**
 * Refreshes every surface that reads collections: the index, the collection
 * pages, the listing, and the navbar's Collections and Category menus — those
 * menus are rendered by the root layout from tagged caches, so a new, renamed
 * or hidden collection (or the first piece in a category) has to bust the tags
 * as well as the paths.
 */
export function revalidateCollectionSurfaces() {
  try {
    revalidateTag(NAV_COLLECTIONS_TAG);
    revalidateTag(NAV_CATEGORIES_TAG);
    revalidatePath("/collections");
    revalidatePath("/collections/[slug]", "page");
    revalidatePath("/shop");
  } catch {
    // no-op outside the Next runtime (scripts, tests)
  }
}
