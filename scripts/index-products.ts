/**
 * Product Indexer — Crawls all vinyl products from Crystallize Discovery API
 * and writes category-sharded JSON files to data/categories/.
 *
 * Usage: npx tsx scripts/index-products.ts
 */

const TENANT = "furnitut";
const DISCOVERY_API = `https://api.crystallize.com/${TENANT}/discovery`;
const BASE_PATH = "/entertainment/vinyl";
const PAGE_SIZE = 100;

const CATEGORY_TREE_QUERY = `
query CategoryTree {
  browse {
    category(path: "${BASE_PATH}", pagination: {limit: 100}) {
      hits {
        name
        path
        ... on category {
          children(filters: {shape: {equals: "category"}}) {
            hits {
              name
              path
              ... on category {
                children(filters: {shape: {equals: "category"}}) {
                  hits { name, path }
                }
              }
            }
          }
        }
      }
    }
  }
}`;

const PRODUCTS_QUERY = `
query Products($path: String!, $limit: Int!, $skip: Int!) {
  browse {
    product(path: $path, pagination: {limit: $limit, skip: $skip}) {
      summary {
        totalHits
        hasMoreHits
      }
      hits {
        name
        path
        description
        details {
          title
          description
        }
        defaultVariant {
          sku
          defaultPrice
          firstImage {
            variants(types: "avif", minWidth: 200) {
              url
              key
              width
              height
            }
          }
        }
      }
    }
  }
}`;

interface CategoryNode {
  name: string;
  path: string;
  children?: { hits: CategoryNode[] };
}

interface DetailSection {
  title: string;
  description: { textContent?: string; children?: DetailSection[] }[] | null;
}

interface ProductHit {
  name: string;
  path: string;
  description: { textContent: string }[] | null;
  details: DetailSection[] | null;
  defaultVariant: {
    sku: string;
    defaultPrice: number;
    firstImage: {
      variants: { url: string; key: string; width: number; height: number }[];
    } | null;
  };
}

interface IndexedProduct {
  name: string;
  path: string;
  sku: string;
  price: number;
  description: string;
  artist: string;
  image: { url: string; width: number; height: number } | null;
  categoryPath: string;
}

interface CategoryShard {
  category: string;
  categoryPath: string;
  lastUpdated: string;
  productCount: number;
  products: IndexedProduct[];
}

async function gql(query: string, variables?: Record<string, unknown>) {
  const res = await fetch(DISCOVERY_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`API error: ${res.status} ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GraphQL errors: ${JSON.stringify(json.errors)}`);
  return json.data;
}

function flattenCategories(nodes: CategoryNode[]): { name: string; path: string }[] {
  const result: { name: string; path: string }[] = [];
  for (const node of nodes) {
    result.push({ name: node.name, path: node.path });
    if (node.children?.hits) {
      result.push(...flattenCategories(node.children.hits));
    }
  }
  return result;
}

async function fetchAllProducts(categoryPath: string): Promise<ProductHit[]> {
  const all: ProductHit[] = [];
  let skip = 0;
  let hasMore = true;

  while (hasMore) {
    const data = await gql(PRODUCTS_QUERY, {
      path: `${categoryPath}/*`,
      limit: PAGE_SIZE,
      skip,
    });
    const browse = data.browse.product;
    all.push(...browse.hits);
    hasMore = browse.summary.hasMoreHits;
    skip += PAGE_SIZE;

    process.stdout.write(`  ${all.length}/${browse.summary.totalHits} products\r`);
  }
  console.log();
  return all;
}

function extractTextContent(nodes: { textContent?: string; children?: any[] }[]): string {
  const parts: string[] = [];
  for (const node of nodes) {
    if (node.textContent) parts.push(node.textContent.trim());
    if (node.children) parts.push(extractTextContent(node.children));
  }
  return parts.filter(Boolean).join(" ");
}

function extractArtist(details: DetailSection[] | null): string {
  if (!details) return "";
  const artistSection = details.find((d) => d.title === "Artist");
  if (!artistSection?.description) return "";
  return extractTextContent(artistSection.description).trim();
}

function toIndexedProduct(hit: ProductHit, categoryPath: string): IndexedProduct {
  const desc = hit.description
    ?.map((d) => d.textContent)
    .filter(Boolean)
    .join(" ") ?? "";

  const image = hit.defaultVariant.firstImage?.variants?.find((v) => v.width >= 400)
    ?? hit.defaultVariant.firstImage?.variants?.[0]
    ?? null;

  return {
    name: hit.name,
    path: hit.path,
    sku: hit.defaultVariant.sku,
    price: hit.defaultVariant.defaultPrice,
    description: desc,
    artist: extractArtist(hit.details),
    image: image ? { url: image.url, width: image.width, height: image.height } : null,
    categoryPath,
  };
}

async function main() {
  const fs = await import("fs/promises");
  const path = await import("path");
  const { fileURLToPath } = await import("url");

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(__dirname, "..");
  const dataDir = path.join(projectRoot, "data", "categories");
  await fs.mkdir(dataDir, { recursive: true });

  console.log("Fetching category tree...");
  const treeData = await gql(CATEGORY_TREE_QUERY);
  const root = treeData.browse.category.hits[0];
  const topLevelCategories: CategoryNode[] = root.children?.hits ?? [];

  // Index per top-level genre (Rock, Pop, Electronic, etc.)
  // Each gets its own shard file with all products from its subtree
  const allProducts: IndexedProduct[] = [];

  for (const genre of topLevelCategories) {
    const slug = genre.path.split("/").pop()!;
    console.log(`\nIndexing ${genre.name} (${genre.path})...`);

    const hits = await fetchAllProducts(genre.path);
    const products = hits.map((h) => toIndexedProduct(h, genre.path));

    const shard: CategoryShard = {
      category: genre.name,
      categoryPath: genre.path,
      lastUpdated: new Date().toISOString(),
      productCount: products.length,
      products,
    };

    const filePath = path.join(dataDir, `${slug}.json`);
    await fs.writeFile(filePath, JSON.stringify(shard, null, 2));
    console.log(`  Wrote ${products.length} products to ${slug}.json`);

    allProducts.push(...products);

    // Also index subcategories as separate smaller shards
    const subcats = genre.children?.hits ?? [];
    for (const sub of subcats) {
      const subSlug = `${slug}--${sub.path.split("/").pop()!}`;
      console.log(`  Indexing subcategory ${sub.name}...`);

      const subHits = await fetchAllProducts(sub.path);
      const subProducts = subHits.map((h) => toIndexedProduct(h, sub.path));

      const subShard: CategoryShard = {
        category: sub.name,
        categoryPath: sub.path,
        lastUpdated: new Date().toISOString(),
        productCount: subProducts.length,
        products: subProducts,
      };

      const subFilePath = path.join(dataDir, `${subSlug}.json`);
      await fs.writeFile(subFilePath, JSON.stringify(subShard, null, 2));
    }
  }

  // Write a global index with all products
  const globalShard: CategoryShard = {
    category: "All Vinyl",
    categoryPath: BASE_PATH,
    lastUpdated: new Date().toISOString(),
    productCount: allProducts.length,
    products: allProducts,
  };
  await fs.writeFile(
    path.join(dataDir, "_all.json"),
    JSON.stringify(globalShard, null, 2)
  );

  // Write a category manifest (lightweight, no products)
  const manifest = topLevelCategories.map((g) => ({
    name: g.name,
    path: g.path,
    slug: g.path.split("/").pop(),
    subcategories: (g.children?.hits ?? []).map((s) => ({
      name: s.name,
      path: s.path,
      slug: s.path.split("/").pop(),
    })),
  }));
  await fs.writeFile(
    path.join(dataDir, "_manifest.json"),
    JSON.stringify(manifest, null, 2)
  );

  console.log(`\nDone! Indexed ${allProducts.length} total products.`);
}

main().catch(console.error);
