/**
 * Ranking Generator — Uses Claude Sonnet 4.6 to generate semantically-ranked
 * product lists per category, combining product metadata with behavioral signals.
 *
 * Usage: ANTHROPIC_API_KEY=sk-... npx tsx scripts/generate-rankings.ts
 *
 * This runs offline (build-time/cron) and writes pre-computed rankings
 * to data/rankings/ so the storefront reads static JSON at runtime.
 */

import Anthropic from "@anthropic-ai/sdk";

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
  products: IndexedProduct[];
}

interface SkuSignal {
  sku: string;
  productName: string;
  addToCartCount: number;
  orderedCount: number;
  conversionRate: number;
  totalRevenue: number;
}

interface CoPurchasePair {
  sku: string;
  coCartCount: number;
  jaccard: number;
}

interface SignalsFile {
  signals: SkuSignal[];
  coPurchase?: Record<string, CoPurchasePair[]>;
}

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

const MODEL = "claude-sonnet-4-20250514";
const BATCH_SIZE = 50; // Products per Claude call (keep prompt manageable)

function buildPrompt(
  category: string,
  products: IndexedProduct[],
  signalMap: Map<string, SkuSignal>,
  coPurchaseMap: Map<string, CoPurchasePair[]>,
): string {
  const productList = products.map((p, i) => {
    const signal = signalMap.get(p.sku);
    const signalStr = signal
      ? `| carts: ${signal.addToCartCount}, orders: ${signal.orderedCount}, conv: ${(signal.conversionRate * 100).toFixed(0)}%`
      : "| no purchase data";
    const artistStr = p.artist ? ` | Artist: ${p.artist}` : "";

    // Co-purchase context: show which other products are frequently bought together
    const coPairs = coPurchaseMap.get(p.sku);
    const coStr = coPairs && coPairs.length > 0
      ? `\n   Bought together with: ${coPairs.slice(0, 3).map((c) => {
          const coSignal = signalMap.get(c.sku);
          return `"${coSignal?.productName ?? c.sku}" (${c.coCartCount}× co-carted, J=${c.jaccard.toFixed(2)})`;
        }).join(", ")}`
      : "";

    return `${i + 1}. SKU: ${p.sku} | "${p.name}"${artistStr} | $${p.price.toFixed(2)} ${signalStr}\n   ${p.description.slice(0, 200)}${coStr}`;
  });

  return `You are a music merchandising expert ranking vinyl records for an online store.

CATEGORY: ${category}

Score each product from 0.0 to 1.0 for how well it represents this category and how likely a visitor browsing "${category}" would want to buy it.

Consider:
- Is this a well-known, desirable record for this genre?
- Artist reputation and influence in this genre
- Does the price seem reasonable for the format?
- Purchase signals (higher cart/order counts = proven demand)
- Co-purchase patterns (products frequently bought together indicate complementary appeal — boost products that cluster with other popular items)
- Products with $0 price should be scored lower (price not set)
- Quality and completeness of the description

PRODUCTS:
${productList.join("\n\n")}

Respond with a JSON array, one object per product, sorted by score descending:
[{"sku": "...", "score": 0.85, "reason": "short reason"}]

Return ONLY the JSON array, no other text.`;
}

async function rankBatch(
  client: Anthropic,
  category: string,
  products: IndexedProduct[],
  signalMap: Map<string, SkuSignal>,
  coPurchaseMap: Map<string, CoPurchasePair[]>,
): Promise<{ sku: string; score: number; reason: string }[]> {
  const prompt = buildPrompt(category, products, signalMap, coPurchaseMap);

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  // Extract JSON from response (handle possible markdown wrapping)
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error("Failed to parse ranking response:", text.slice(0, 200));
    // Fallback: return products with default scores
    return products.map((p) => ({
      sku: p.sku,
      score: 0.5,
      reason: "Failed to rank",
    }));
  }

  return JSON.parse(jsonMatch[0]);
}

async function main() {
  const fs = await import("fs/promises");
  const path = await import("path");
  const { fileURLToPath } = await import("url");
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const projectRoot = path.resolve(__dirname, "..");

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Set ANTHROPIC_API_KEY environment variable");
    process.exit(1);
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const categoriesDir = path.join(projectRoot, "data", "categories");
  const rankingsDir = path.join(projectRoot, "data", "rankings");
  await fs.mkdir(rankingsDir, { recursive: true });

  // Load behavioral signals
  let signalMap = new Map<string, SkuSignal>();
  let coPurchaseMap = new Map<string, CoPurchasePair[]>();
  try {
    const signalsRaw = await fs.readFile(
      path.join(projectRoot, "data", "signals.json"),
      "utf-8"
    );
    const signalsData: SignalsFile = JSON.parse(signalsRaw);
    for (const s of signalsData.signals) {
      signalMap.set(s.sku, s);
    }
    if (signalsData.coPurchase) {
      for (const [sku, pairs] of Object.entries(signalsData.coPurchase)) {
        coPurchaseMap.set(sku, pairs);
      }
    }
    console.log(`Loaded signals for ${signalMap.size} SKUs, co-purchase data for ${coPurchaseMap.size} SKUs`);
  } catch {
    console.log("No signals file found, proceeding without behavioral data");
  }

  // Process each category shard — optionally filter by prefix (e.g. "rock")
  const prefix = process.argv[2]; // e.g. `npx tsx scripts/generate-rankings.ts rock`
  const files = (await fs.readdir(categoriesDir)).filter(
    (f) =>
      f.endsWith(".json") &&
      !f.startsWith("_") &&
      (!prefix || f.startsWith(prefix))
  );
  if (prefix) console.log(`Filtering to "${prefix}*" — ${files.length} shards`);

  for (const file of files) {
    const shardRaw = await fs.readFile(path.join(categoriesDir, file), "utf-8");
    const shard: CategoryShard = JSON.parse(shardRaw);

    if (shard.products.length === 0) {
      console.log(`Skipping ${shard.category} (empty)`);
      continue;
    }

    console.log(
      `\nRanking ${shard.category} (${shard.products.length} products)...`
    );

    // Process in batches
    const allRankings: { sku: string; score: number; reason: string }[] = [];
    for (let i = 0; i < shard.products.length; i += BATCH_SIZE) {
      const batch = shard.products.slice(i, i + BATCH_SIZE);
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(shard.products.length / BATCH_SIZE);
      process.stdout.write(`  Batch ${batchNum}/${totalBatches}...`);

      const ranked = await rankBatch(client, shard.category, batch, signalMap, coPurchaseMap);
      allRankings.push(...ranked);
      console.log(` done (${ranked.length} ranked)`);
    }

    // Build ranked product list
    const scoreMap = new Map(allRankings.map((r) => [r.sku, r]));
    const rankedProducts: RankedProduct[] = shard.products
      .map((p) => {
        const ranking = scoreMap.get(p.sku);
        return {
          sku: p.sku,
          name: p.name,
          path: p.path,
          price: p.price,
          description: p.description,
          artist: p.artist ?? "",
          image: p.image,
          relevanceScore: ranking?.score ?? 0.5,
          reasoning: ranking?.reason ?? "",
        };
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    const output: CategoryRanking = {
      category: shard.category,
      categoryPath: shard.categoryPath,
      generatedAt: new Date().toISOString(),
      model: MODEL,
      productCount: rankedProducts.length,
      products: rankedProducts,
    };

    const outFile = file; // Same name in rankings dir
    await fs.writeFile(
      path.join(rankingsDir, outFile),
      JSON.stringify(output, null, 2)
    );
    console.log(
      `  Wrote rankings to ${outFile} (top: "${rankedProducts[0]?.name}" @ ${rankedProducts[0]?.relevanceScore})`
    );
  }

  console.log("\nDone! All rankings generated.");
}

main().catch(console.error);
