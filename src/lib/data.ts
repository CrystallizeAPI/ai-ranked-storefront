import { readFile } from "fs/promises";
import { join } from "path";
import type { CoPurchaseMap } from "./taste";

interface RankedProduct {
  sku: string;
  name: string;
  path: string;
  price: number;
  description: string;
  artist: string;
  image: { url: string; width: number; height: number } | null;
  relevanceScore: number;
  reasoning: string;
}

interface CategoryRanking {
  category: string;
  categoryPath: string;
  generatedAt: string;
  model: string;
  productCount: number;
  products: RankedProduct[];
}

interface ManifestEntry {
  name: string;
  path: string;
  slug: string;
  subcategories: { name: string; path: string; slug: string }[];
}

// In-memory cache (lives per server instance, reset on deploy)
const rankingCache = new Map<string, CategoryRanking>();
const manifestCache: { data: ManifestEntry[] | null } = { data: null };

const DATA_DIR = join(process.cwd(), "data");

export type { RankedProduct, CategoryRanking, ManifestEntry };

export async function getManifest(): Promise<ManifestEntry[]> {
  if (manifestCache.data) return manifestCache.data;
  const raw = await readFile(join(DATA_DIR, "categories", "_manifest.json"), "utf-8");
  manifestCache.data = JSON.parse(raw);
  return manifestCache.data!;
}

// Demo is scoped to Rock — root shows Rock subcategories
const ROOT_GENRE = "rock";

/**
 * Resolves URL segments to the right ranking file.
 * - [] → rock.json (all Rock products)
 * - ["punk"] → rock--punk.json
 */
function segmentsToFile(segments: string[]): string {
  if (segments.length === 0) return `${ROOT_GENRE}.json`;
  return `${ROOT_GENRE}--${segments[0]}.json`;
}

async function loadRanking(file: string): Promise<CategoryRanking | null> {
  if (rankingCache.has(file)) return rankingCache.get(file)!;

  // Try rankings first (Claude-ranked), fall back to categories (unranked)
  for (const dir of ["rankings", "categories"]) {
    try {
      const raw = await readFile(join(DATA_DIR, dir, file), "utf-8");
      const data = JSON.parse(raw);

      // Normalize category shard format to ranking format
      if ("products" in data && data.products.length > 0 && !("relevanceScore" in data.products[0])) {
        const ranking: CategoryRanking = {
          category: data.category,
          categoryPath: data.categoryPath,
          generatedAt: data.lastUpdated,
          model: "unranked",
          productCount: data.productCount,
          products: data.products.map((p: Record<string, unknown>) => ({
            sku: p.sku,
            name: p.name,
            path: p.path,
            price: p.price,
            description: p.description,
            artist: p.artist ?? "",
            image: p.image,
            relevanceScore: 0.5,
            reasoning: "",
          })),
        };
        rankingCache.set(file, ranking);
        return ranking;
      }

      rankingCache.set(file, data);
      return data;
    } catch {
      continue;
    }
  }

  return null;
}

export interface BrowseResult {
  categoryName: string | null;
  categories: { name: string; path: string }[];
  products: RankedProduct[];
  totalHits: number;
  hasMoreHits: boolean;
}

export async function fetchVinylDataFromFiles(
  segments: string[] = [],
  limit = 25,
  skip = 0
): Promise<BrowseResult> {
  const manifest = await getManifest();

  // Determine subcategories to show
  let categories: { name: string; path: string }[] = [];
  let categoryName: string | null = null;

  // Demo scoped to Rock — root shows Rock subcategories
  const genre = manifest.find((m) => m.slug === ROOT_GENRE);

  if (segments.length === 0) {
    // Root: show Rock subcategories
    categories = genre?.subcategories.map((s) => ({ name: s.name, path: s.path })) ?? [];
    categoryName = null;
  } else {
    // Subcategory level
    const sub = genre?.subcategories.find((s) => s.slug === segments[0]);
    categoryName = sub?.name ?? segments[0];
    categories = []; // Leaf level, no further drill-down
  }

  // Load ranked products
  const file = segmentsToFile(segments);
  const ranking = await loadRanking(file);

  if (!ranking) {
    return { categoryName, categories, products: [], totalHits: 0, hasMoreHits: false };
  }

  const products = ranking.products.slice(skip, skip + limit);
  const totalHits = ranking.productCount;
  const hasMoreHits = skip + limit < totalHits;

  return { categoryName, categories, products, totalHits, hasMoreHits };
}

/**
 * Load ALL ranked Rock products across every subcategory.
 * Used for cross-genre recommendations.
 */
export async function getAllRockProducts(): Promise<RankedProduct[]> {
  const rootRanking = await loadRanking(`${ROOT_GENRE}.json`);
  if (rootRanking) return rootRanking.products;

  // Fallback: aggregate subcategories
  const manifest = await getManifest();
  const genre = manifest.find((m) => m.slug === ROOT_GENRE);
  if (!genre) return [];

  const all: RankedProduct[] = [];
  for (const sub of genre.subcategories) {
    const file = `${ROOT_GENRE}--${sub.slug}.json`;
    const ranking = await loadRanking(file);
    if (ranking) all.push(...ranking.products);
  }
  return all;
}

/**
 * Find a single product by SKU across all loaded data.
 */
export async function getProductBySku(
  sku: string
): Promise<RankedProduct | null> {
  const all = await getAllRockProducts();
  return all.find((p) => p.sku === sku) ?? null;
}

// ---------------------------------------------------------------------------
// Co-purchase data — server-side loader
// ---------------------------------------------------------------------------

let coPurchaseCache: CoPurchaseMap | null = null;

export async function getCoPurchaseMap(): Promise<CoPurchaseMap> {
  if (coPurchaseCache) return coPurchaseCache;
  try {
    const raw = await readFile(join(DATA_DIR, "signals.json"), "utf-8");
    const data = JSON.parse(raw);
    coPurchaseCache = data.coPurchase ?? {};
    return coPurchaseCache!;
  } catch {
    return {};
  }
}
