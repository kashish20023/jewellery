/**
 * Imports the house catalogue (scripts/local-catalogue.ts) into the database.
 *
 * For every entry it:
 *   1. normalises each source photograph from `source-photography/` (HEIC and
 *      oversized JPEGs included) into a web-sized JPEG,
 *   2. uploads it to Cloudinary under a deterministic public ID, and
 *   3. upserts the product, its variant, its media rows and its collection links,
 *      exactly as the admin portal's "new product" form would write them.
 *
 * Usage:
 *   pnpm catalogue:import --dry-run      # validate the mapping, touch nothing
 *   pnpm catalogue:import                # upload + write (re-runnable, idempotent)
 *   pnpm catalogue:import --skip-upload  # reuse the URLs already in the manifest
 *   pnpm catalogue:import --purge-demo   # also delete products that are not in the catalogue
 *   pnpm catalogue:import --purge-only   # run only the purge (no photography needed)
 *   pnpm catalogue:import --only=slug-a,slug-b
 *
 * Re-running is safe: public IDs and slugs are stable, so uploads overwrite in
 * place and products are updated rather than duplicated.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";
import { cloudinaryConfig, cloudinaryUpload } from "../src/lib/admin/storage";
import { rupeesToPaise } from "../src/lib/money";
import { CATALOGUE, CATALOGUE_COLLECTIONS, type CatalogueEntry } from "./local-catalogue";

try {
  (process as unknown as { loadEnvFile?: (p?: string) => void }).loadEnvFile?.(".env");
} catch {
  /* no .env on disk — rely on the ambient environment */
}

const run = promisify(execFile);
const db = new PrismaClient();

const ROOT = process.cwd();
/**
 * The original photography. It lives outside `public/` so the ~270 MB of
 * camera-resolution originals never ship with the build; the folder it
 * arrived in is still accepted as a fallback.
 */
const SOURCE_DIRS = [path.join(ROOT, "source-photography"), path.join(ROOT, "public", "Jewellery ")];
let SOURCE_DIR = SOURCE_DIRS[0];
const MANIFEST = path.join(ROOT, "docs", "local-catalogue-manifest.json");
const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".heic", ".webp"]);
/** Delivery width; Cloudinary still negotiates the format with f_auto. */
const DELIVERY = "f_auto,q_auto,w_1400";

const DRY_RUN = process.argv.includes("--dry-run");
const SKIP_UPLOAD = process.argv.includes("--skip-upload");
const PURGE_ONLY = process.argv.includes("--purge-only");
const PURGE_DEMO = PURGE_ONLY || process.argv.includes("--purge-demo");
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").replace("--only=", "").split(",").filter(Boolean);

type Manifest = Record<string, { publicId: string; url: string; bytes: number }>;

/** "Emerald Pear Drop Earrings" + category → CW-EAR-07 style group code. */
const CATEGORY_CODE: Record<string, string> = {
  necklaces: "NK",
  chokers: "CH",
  earrings: "ER",
  rings: "RG",
  bracelets: "BR",
  bangles: "BN",
  brooches: "BO",
  mangalsutra: "MS",
};

function skuGroupFor(entry: CatalogueEntry, index: number): string {
  const code = CATEGORY_CODE[entry.category] || "XX";
  return `CW-${code}-${String(index + 1).padStart(3, "0")}`;
}

function deliveryUrl(secureUrl: string): string {
  return secureUrl.replace("/image/upload/", `/image/upload/${DELIVERY}/`);
}

/** Normalises any source photograph into a web-sized JPEG in a temp folder. */
async function normalise(file: string, outDir: string, outName: string): Promise<string> {
  const target = path.join(outDir, `${outName}.jpg`);
  await run("magick", [file, "-auto-orient", "-resize", "2000x2000>", "-quality", "86", "-strip", target]);
  return target;
}

async function readManifest(): Promise<Manifest> {
  try {
    return JSON.parse(await fs.readFile(MANIFEST, "utf8")) as Manifest;
  } catch {
    return {};
  }
}

/** Every entry must name real files, and every photograph must be used once. */
async function resolveSourceDir(): Promise<void> {
  for (const dir of SOURCE_DIRS) {
    try {
      await fs.access(dir);
      SOURCE_DIR = dir;
      return;
    } catch {
      /* try the next candidate */
    }
  }
  throw new Error(`No photography folder found. Looked in: ${SOURCE_DIRS.join(", ")}`);
}

async function validateMapping(): Promise<void> {
  const onDisk = (await fs.readdir(SOURCE_DIR)).filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()));
  const referenced = new Map<string, string[]>();
  const problems: string[] = [];

  for (const entry of CATALOGUE) {
    for (const image of entry.images) {
      if (!onDisk.includes(image)) problems.push(`${entry.slug}: no such photograph "${image}"`);
      referenced.set(image, [...(referenced.get(image) || []), entry.slug]);
    }
  }
  for (const [image, slugs] of referenced) {
    if (slugs.length > 1) problems.push(`"${image}" is claimed by ${slugs.join(", ")}`);
  }
  const unused = onDisk.filter((f) => !referenced.has(f));
  if (unused.length) problems.push(`unused photographs: ${unused.join(", ")}`);

  const slugs = CATALOGUE.map((e) => e.slug);
  const dupeSlugs = slugs.filter((s, i) => slugs.indexOf(s) !== i);
  if (dupeSlugs.length) problems.push(`duplicate slugs: ${Array.from(new Set(dupeSlugs)).join(", ")}`);

  console.log(`Catalogue: ${CATALOGUE.length} pieces, ${referenced.size} of ${onDisk.length} photographs mapped.`);
  if (problems.length) {
    for (const p of problems) console.error(`  ✗ ${p}`);
    throw new Error(`${problems.length} mapping problem(s); nothing was written.`);
  }
}

async function uploadImages(entries: CatalogueEntry[], manifest: Manifest): Promise<Manifest> {
  const config = cloudinaryConfig();
  if (!config) throw new Error("Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET).");

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "catalogue-"));
  let uploaded = 0;
  try {
    for (const entry of entries) {
      for (const [i, image] of entry.images.entries()) {
        const publicId = `${config.folder}/products/${entry.slug}/${i + 1}`;
        if (SKIP_UPLOAD && manifest[image]) continue;
        const prepared = await normalise(path.join(SOURCE_DIR, image), tmp, `${entry.slug}-${i + 1}`);
        const buffer = await fs.readFile(prepared);
        const result = await cloudinaryUpload({
          file: buffer,
          publicId,
          contentType: "image/jpeg",
          overwrite: true,
          config,
        });
        manifest[image] = { publicId: result.publicId, url: deliveryUrl(result.url), bytes: result.bytes };
        uploaded += 1;
        process.stdout.write(`\r  uploaded ${uploaded} photograph(s)…`);
      }
    }
    if (uploaded) process.stdout.write("\n");
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
  return manifest;
}

async function writeCollections(manifest: Manifest): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const c of CATALOGUE_COLLECTIONS) {
    const banner = manifest[c.bannerImage]?.url ?? null;
    const row = await db.collection.upsert({
      where: { slug: c.slug },
      update: {
        title: c.title,
        description: c.description,
        bannerImageUrl: banner,
        displayOrder: c.displayOrder,
        showInNav: true,
        isArchived: false,
      },
      create: {
        slug: c.slug,
        title: c.title,
        description: c.description,
        bannerImageUrl: banner,
        displayOrder: c.displayOrder,
        showInNav: true,
      },
      select: { id: true },
    });
    ids.set(c.slug, row.id);
  }
  return ids;
}

async function writeProduct(entry: CatalogueEntry, index: number, manifest: Manifest, collectionIds: Map<string, string>): Promise<void> {
  const skuGroup = skuGroupFor(entry, index);
  const sku = `${skuGroup}-01`;

  const product = await db.product.upsert({
    where: { slug: entry.slug },
    update: {
      skuGroup,
      title: entry.title,
      description: entry.description,
      materialSummary: entry.materialSummary,
      stoneDetails: entry.stoneDetails ?? null,
      stylingTip: entry.stylingTip ?? null,
      category: entry.category,
      isNewArrival: Boolean(entry.isNewArrival),
      isBestSeller: Boolean(entry.isBestSeller),
      isArchived: false,
    },
    create: {
      slug: entry.slug,
      skuGroup,
      title: entry.title,
      description: entry.description,
      materialSummary: entry.materialSummary,
      stoneDetails: entry.stoneDetails ?? null,
      stylingTip: entry.stylingTip ?? null,
      category: entry.category,
      isNewArrival: Boolean(entry.isNewArrival),
      isBestSeller: Boolean(entry.isBestSeller),
    },
    select: { id: true },
  });

  await db.variant.upsert({
    where: { sku },
    update: {
      productId: product.id,
      metalType: entry.metalType,
      metalColour: entry.metalColour,
      size: entry.size ?? null,
      pricePaise: rupeesToPaise(entry.priceInr),
      stockQuantity: entry.stockQuantity ?? 1,
      leadTimeDays: 10,
      isPurchaseEnabled: true,
      isArchived: false,
    },
    create: {
      productId: product.id,
      sku,
      metalType: entry.metalType,
      metalColour: entry.metalColour,
      size: entry.size ?? null,
      pricePaise: rupeesToPaise(entry.priceInr),
      stockQuantity: entry.stockQuantity ?? 1,
      leadTimeDays: 10,
    },
  });

  // Photography is replaced wholesale so the order in the catalogue wins.
  await db.productMedia.deleteMany({ where: { productId: product.id } });
  await db.productMedia.createMany({
    data: entry.images.map((image, i) => ({
      productId: product.id,
      url: manifest[image].url,
      altText: i === 0 ? `${entry.title} — ${entry.materialSummary}` : `${entry.title} — view ${i + 1}`,
      displayOrder: i + 1,
      isPrimary: i === 0,
      isHoverImage: i === 1,
    })),
  });

  await db.productCollection.deleteMany({ where: { productId: product.id } });
  await db.productCollection.createMany({
    data: entry.collections
      .map((slug) => collectionIds.get(slug))
      .filter((id): id is string => Boolean(id))
      .map((collectionId) => ({ productId: product.id, collectionId })),
    skipDuplicates: true,
  });
}

/** Removes products that are not part of the house catalogue (the demo fixtures). */
async function purgeDemoProducts(): Promise<void> {
  const keep = CATALOGUE.map((e) => e.slug);
  const stale = await db.product.findMany({ where: { slug: { notIn: keep } }, select: { id: true, slug: true } });
  if (!stale.length) {
    console.log("Purge: nothing to remove.");
    return;
  }
  const staleIds = stale.map((p) => p.id);
  const sold = await db.orderItem.findMany({
    where: { variant: { productId: { in: staleIds } } },
    select: { variant: { select: { productId: true } } },
  });
  const soldProductIds = new Set(sold.map((o) => o.variant.productId));

  const deletable = stale.filter((p) => !soldProductIds.has(p.id));
  const archivable = stale.filter((p) => soldProductIds.has(p.id));

  for (const p of deletable) {
    await db.enquiryLead.updateMany({ where: { productId: p.id }, data: { productId: null } });
    await db.appointmentRequest.updateMany({ where: { productId: p.id }, data: { productId: null } });
    await db.product.delete({ where: { id: p.id } });
  }
  if (archivable.length) {
    // A product with order history cannot be deleted without destroying that history.
    await db.product.updateMany({ where: { id: { in: archivable.map((p) => p.id) } }, data: { isArchived: true } });
  }
  console.log(`Purge: deleted ${deletable.length} demo product(s)${archivable.length ? `, archived ${archivable.length} with order history` : ""}.`);

  // Demo collections are archived, not deleted: their rows may be referenced by
  // order history. Archiving is what takes them off the storefront — hiding them
  // from the navbar alone left them on /collections with their stock banners.
  const keepCollections = CATALOGUE_COLLECTIONS.map((c) => c.slug);
  const hidden = await db.collection.updateMany({
    where: { slug: { notIn: keepCollections } },
    data: { showInNav: false, isArchived: true },
  });
  if (hidden.count) console.log(`Purge: archived ${hidden.count} demo collection(s).`);
}

async function main(): Promise<void> {
  if (PURGE_ONLY) {
    // No photography is touched, so this runs anywhere the database is reachable
    // — including against production, where the originals are not checked out.
    await purgeDemoProducts();
    const [products, media] = await Promise.all([db.product.count({ where: { isArchived: false } }), db.productMedia.count()]);
    console.log(`Done: ${products} live product(s), ${media} photograph(s) attached.`);
    return;
  }

  await resolveSourceDir();
  console.log(`Photography source: ${path.relative(ROOT, SOURCE_DIR) || SOURCE_DIR}`);
  await validateMapping();
  const entries = ONLY.length ? CATALOGUE.filter((e) => ONLY.includes(e.slug)) : CATALOGUE;
  if (ONLY.length) console.log(`Importing ${entries.length} selected piece(s).`);

  if (DRY_RUN) {
    console.log("Dry run: mapping is valid, nothing uploaded or written.");
    return;
  }

  let manifest = await readManifest();
  manifest = await uploadImages(entries, manifest);
  await fs.writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  const collectionIds = await writeCollections(manifest);
  for (const [i, entry] of CATALOGUE.entries()) {
    if (ONLY.length && !ONLY.includes(entry.slug)) continue;
    await writeProduct(entry, i, manifest, collectionIds);
    process.stdout.write(`\r  wrote ${entry.slug}`.padEnd(70));
  }
  process.stdout.write("\n");

  if (PURGE_DEMO) await purgeDemoProducts();

  const [products, media] = await Promise.all([db.product.count({ where: { isArchived: false } }), db.productMedia.count()]);
  console.log(`Done: ${products} live product(s), ${media} photograph(s) attached.`);
}

main()
  .catch((error) => {
    console.error(`\nImport failed: ${(error as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
