/**
 * Behavioral Signals Collector — Fetches cart activity from the Crystallize Shop API
 * and generates aggregated signals for the ranking engine.
 *
 * Usage: npx tsx scripts/collect-signals.ts
 */

import { createClient } from "@crystallize/js-api-client";

const TENANT = "furnitut";
const BATCH_SIZE = 20;

interface CartItem {
  name: string;
  quantity: number;
  variant: {
    sku: string;
    product: { id: string; name: string; path: string };
  };
  price: { gross: number; net: number; currency: string };
}

interface Cart {
  id: string;
  state: "cart" | "placed" | "ordered" | "abandoned";
  createdAt: string;
  updatedAt: string;
  items: CartItem[];
  total: { gross: number; currency: string };
}

interface SkuSignal {
  sku: string;
  productName: string;
  productPath: string;
  addToCartCount: number;
  orderedCount: number;
  abandonedCount: number;
  totalQuantityOrdered: number;
  totalRevenue: number;
  conversionRate: number; // ordered / (ordered + abandoned + active)
  lastSeen: string;
}

const CARTS_QUERY = `
query ListCarts($limit: Int!, $skip: Int!) {
  carts(limit: $limit, skip: $skip) {
    summary { totalHits }
    hits {
      id
      state
      createdAt
      updatedAt
      items {
        name
        quantity
        variant {
          sku
          product {
            id
            name
            path
          }
        }
        price {
          gross
          net
          currency
        }
      }
      total {
        gross
        currency
      }
    }
  }
}`;

async function fetchAllCarts(
  client: ReturnType<typeof createClient>,
  states?: string[]
): Promise<Cart[]> {
  const all: Cart[] = [];
  let skip = 0;
  let hasMore = true;

  while (hasMore) {
    const data: any = await client.shopCartApi(CARTS_QUERY, {
      limit: BATCH_SIZE,
      skip,
    });
    const carts = data.carts;
    all.push(...carts.hits);
    skip += BATCH_SIZE;
    hasMore = all.length < carts.summary.totalHits;
    process.stdout.write(`  Fetched ${all.length}/${carts.summary.totalHits} carts\r`);
  }
  console.log();
  return all;
}

function aggregateSignals(carts: Cart[]): Map<string, SkuSignal> {
  const signals = new Map<string, SkuSignal>();

  for (const cart of carts) {
    for (const item of cart.items) {
      const sku = item.variant?.sku;
      if (!sku) continue;

      let signal = signals.get(sku);
      if (!signal) {
        signal = {
          sku,
          productName: item.variant.product?.name ?? item.name,
          productPath: item.variant.product?.path ?? "",
          addToCartCount: 0,
          orderedCount: 0,
          abandonedCount: 0,
          totalQuantityOrdered: 0,
          totalRevenue: 0,
          conversionRate: 0,
          lastSeen: cart.updatedAt,
        };
        signals.set(sku, signal);
      }

      signal.addToCartCount += 1;

      if (cart.state === "ordered") {
        signal.orderedCount += 1;
        signal.totalQuantityOrdered += item.quantity;
        signal.totalRevenue += item.price.gross;
      } else if (cart.state === "abandoned") {
        signal.abandonedCount += 1;
      }

      if (cart.updatedAt > signal.lastSeen) {
        signal.lastSeen = cart.updatedAt;
      }
    }
  }

  // Calculate conversion rates
  for (const signal of signals.values()) {
    const total = signal.orderedCount + signal.abandonedCount +
      (signal.addToCartCount - signal.orderedCount - signal.abandonedCount);
    signal.conversionRate = total > 0 ? signal.orderedCount / total : 0;
  }

  return signals;
}

// ------- Co-purchase matrix -------
// For each SKU, find the top-N SKUs most frequently seen in the same cart.
// Similarity = Jaccard index: |carts containing both| / |carts containing either|

interface CoPurchasePair {
  sku: string;
  coCartCount: number; // carts where both appear
  jaccard: number;     // |A∩B| / |A∪B|
}

const CO_TOP_N = 10; // store top 10 related items per SKU

function computeCoPurchaseMatrix(
  carts: Cart[],
  signals: Map<string, SkuSignal>,
): Map<string, CoPurchasePair[]> {
  // Build SKU → set of cart IDs
  const skuCarts = new Map<string, Set<string>>();
  for (const cart of carts) {
    for (const item of cart.items) {
      const sku = item.variant?.sku;
      if (!sku) continue;
      let s = skuCarts.get(sku);
      if (!s) {
        s = new Set();
        skuCarts.set(sku, s);
      }
      s.add(cart.id);
    }
  }

  // For each pair of SKUs that share at least one cart, compute Jaccard
  const result = new Map<string, CoPurchasePair[]>();
  const skus = [...skuCarts.keys()];

  for (let i = 0; i < skus.length; i++) {
    const skuA = skus[i];
    const cartsA = skuCarts.get(skuA)!;
    const pairs: CoPurchasePair[] = [];

    for (let j = 0; j < skus.length; j++) {
      if (i === j) continue;
      const skuB = skus[j];
      const cartsB = skuCarts.get(skuB)!;

      // Intersection
      let intersection = 0;
      for (const cid of cartsA) {
        if (cartsB.has(cid)) intersection++;
      }
      if (intersection === 0) continue;

      const union = cartsA.size + cartsB.size - intersection;
      pairs.push({
        sku: skuB,
        coCartCount: intersection,
        jaccard: intersection / union,
      });
    }

    // Keep top N by Jaccard
    pairs.sort((a, b) => b.jaccard - a.jaccard || b.coCartCount - a.coCartCount);
    result.set(skuA, pairs.slice(0, CO_TOP_N));
  }

  return result;
}

async function main() {
  const fs = await import("fs/promises");
  const path = await import("path");

  if (!process.env.CRYSTALLIZE_ACCESS_TOKEN_ID || !process.env.CRYSTALLIZE_ACCESS_TOKEN_SECRET) {
    console.error("Set CRYSTALLIZE_ACCESS_TOKEN_ID and CRYSTALLIZE_ACCESS_TOKEN_SECRET");
    process.exit(1);
  }

  const client = createClient({
    tenantIdentifier: TENANT,
    accessTokenId: process.env.CRYSTALLIZE_ACCESS_TOKEN_ID,
    accessTokenSecret: process.env.CRYSTALLIZE_ACCESS_TOKEN_SECRET,
  });

  console.log("Fetching all carts...");
  const carts = await fetchAllCarts(client);
  console.log(`Found ${carts.length} carts total`);

  const byState = {
    cart: carts.filter((c) => c.state === "cart").length,
    placed: carts.filter((c) => c.state === "placed").length,
    ordered: carts.filter((c) => c.state === "ordered").length,
    abandoned: carts.filter((c) => c.state === "abandoned").length,
  };
  console.log("Cart states:", byState);

  console.log("\nAggregating signals...");
  const signals = aggregateSignals(carts);
  console.log(`Signals for ${signals.size} unique SKUs`);

  // Sort by conversion rate * addToCartCount (popularity-weighted conversion)
  const sorted = [...signals.values()].sort(
    (a, b) =>
      b.conversionRate * b.addToCartCount - a.conversionRate * a.addToCartCount
  );

  // ------- Co-purchase (bought-together) matrix -------
  // Two SKUs co-occur when they appear in the same cart.
  // We store the top-N most frequently co-carted SKUs for each SKU,
  // along with the Jaccard similarity (|A∩B| / |A∪B|) so the signal
  // is independent of absolute cart volume.
  console.log("\nComputing co-purchase matrix...");
  const coPurchase = computeCoPurchaseMatrix(carts, signals);
  console.log(`Co-purchase pairs for ${coPurchase.size} SKUs`);

  const output = {
    generatedAt: new Date().toISOString(),
    totalCarts: carts.length,
    cartStates: byState,
    uniqueSkus: signals.size,
    signals: sorted,
    coPurchase: Object.fromEntries(coPurchase),
  };

  const { fileURLToPath } = await import("url");
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(__dirname, "..");
  const outPath = path.join(projectRoot, "data", "signals.json");
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(output, null, 2));
  console.log(`\nWrote signals to data/signals.json`);

  // Show top performers
  console.log("\nTop 10 by weighted conversion:");
  for (const s of sorted.slice(0, 10)) {
    console.log(
      `  ${s.productName} (${s.sku}): ${s.orderedCount} orders, ${s.addToCartCount} carts, ${(s.conversionRate * 100).toFixed(0)}% conv`
    );
  }

  // Show co-purchase examples
  console.log("\nCo-purchase examples:");
  let shown = 0;
  for (const [sku, pairs] of coPurchase) {
    if (pairs.length === 0 || shown >= 5) continue;
    const name = signals.get(sku)?.productName ?? sku;
    const top = pairs.slice(0, 3).map((p) => `${signals.get(p.sku)?.productName ?? p.sku} (${p.coCartCount}× / J=${p.jaccard.toFixed(2)})`);
    console.log(`  ${name} → ${top.join(", ")}`);
    shown++;
  }
}

main().catch(console.error);
