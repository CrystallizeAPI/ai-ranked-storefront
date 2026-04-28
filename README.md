# Rock Vinyl — AI-Ranked Record Store

A semantic merchandising engine that uses Claude to rank ~4,600 vinyl records by relevance, fused with real behavioral purchase data and real-time client-side personalization. Built on Next.js, Crystallize, and Anthropic.

## Architecture

The system is a **three-layer collaborative ranking engine**: an offline batch pipeline computes base rankings, the storefront serves them as static JSON (zero runtime AI calls), and a client-side taste engine personalizes the order in real time.

```
┌──────────────────────────────────────────────────────────────┐
│                      OFFLINE PIPELINE                        │
│                                                              │
│  Crystallize ──→ index-products ──→ data/categories/         │
│  Discovery API                      (56 JSON shards, ~4.6k   │
│                                      products)               │
│                                                              │
│  Crystallize ──→ collect-signals ──→ data/signals.json       │
│  Shop Cart API                      (per-SKU: cart count,    │
│                                      orders, conversion rate,│
│                                      revenue)                │
│                                                              │
│  category shard ─┐                                           │
│  + signals ──────┤──→ Claude Sonnet 4.6 ──→ data/rankings/   │
│  + prompt ───────┘    (batches of 50)       (scored JSON,    │
│                                              0.0–1.0 per SKU)│
└──────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────┐
│                   RUNTIME STOREFRONT                         │
│                                                              │
│  data/rankings/*.json ──→ data.ts ──→ SSR pages              │
│  (pre-computed scores)    (in-memory   (first 25 products)   │
│                            cache)                            │
│                              │                               │
│                              ├──→ /api/products (pagination) │
│                              ├──→ /api/cart (Crystallize)    │
│                              └──→ /api/co-purchase (graph)   │
└──────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────────┐
│                  CLIENT-SIDE TASTE ENGINE                    │
│                                                              │
│  AddToCartButton ──→ recordTaste() ──→ localStorage profile  │
│                      (artist × 2,       { artists: {},       │
│                       subgenre × 1,       genres: {},        │
│                       time decay)         items: [] }        │
│                              │                               │
│  /api/co-purchase ──→ setCoPurchaseData() ──→ graph in memory│
│                              │                               │
│  profileToVector() ──→ cosine similarity ──→ re-sorted grid  │
│  productToVector()    (decay-weighted,       ★ For you badge │
│    + co-purchase        multi-dimensional                    │
│    expansion            distance, 0–1)                       │
│                                                              │
│  finalScore = relevance + 0.3 × cosineSim(profile, product)  │
└──────────────────────────────────────────────────────────────┘
```

### Layer 1: Offline Pipeline

Three scripts run sequentially (`npm run pipeline`) to build pre-computed rankings:

#### 1. Index Products (`scripts/index-products.ts`)

Crawls the Crystallize Discovery API and writes every product into category-level JSON shards under `data/categories/`. Each shard (e.g. `rock--punk.json`) contains all products for that category with name, SKU, price, description, artist, and image. Produces 56 shard files covering 8 top-level genres and their subcategories.

#### 2. Collect Signals (`scripts/collect-signals.ts`)

Queries the Crystallize Shop Cart API for behavioral data. Fetches all carts (active, placed, ordered, abandoned) and aggregates two types of signals:

**Per-SKU signals:**

| Signal | Description |
|--------|-------------|
| `addToCartCount` | Total times the SKU appeared in any cart |
| `orderedCount` | Times the SKU appeared in an ordered cart |
| `abandonedCount` | Times the SKU appeared in an abandoned cart |
| `conversionRate` | `orderedCount / totalInteractions` |
| `totalRevenue` | Sum of gross revenue from ordered carts |

**Co-purchase matrix (bought-together):**

For every pair of SKUs that appear in the same cart, we compute the **Jaccard similarity**:

$$J(A, B) = \frac{|carts(A) \cap carts(B)|}{|carts(A) \cup carts(B)|}$$

This measures how strongly two products are associated — a Jaccard of 0.5 means half of all carts containing either product contain both. For each SKU, the top 10 most co-carted SKUs (by Jaccard) are stored. This gives us a sparse product similarity graph derived purely from buying behavior.

Signals are sorted by `conversionRate × addToCartCount` (popularity-weighted conversion) and written to `data/signals.json` along with the co-purchase graph.

#### 3. Generate Rankings (`scripts/generate-rankings.ts`)

The core ranking step. For each category shard, the script:

1. Loads the shard's products and joins behavioral signals + co-purchase neighbors by SKU
2. Splits into **batches of 50** products (to keep prompt length manageable)
3. Sends each batch to **Claude Sonnet 4.6** with a structured prompt (including "bought together with" context for products with co-purchase data)
4. Parses the JSON response and merges all batches
5. Sorts by score descending and writes to `data/rankings/`

Supports a prefix filter argument (e.g. `npx tsx scripts/generate-rankings.ts rock`) to re-rank only specific genres.

### Layer 2: Runtime Storefront

The Next.js app reads pre-generated JSON at startup — **zero API calls to Crystallize or Anthropic at runtime**.

- `src/lib/data.ts` — Loads ranking files and co-purchase graph into memory, falls back to unranked category shards
- `src/app/[[...segments]]/page.tsx` — Catch-all route for genre/subcategory navigation, server-renders the first 25 products
- `src/app/product/[sku]/page.tsx` — Product detail page with taste-aware recommendations
- `src/app/checkout/page.tsx` — Split-view checkout: live recommendations on the left, order summary + form on the right (email-first for browser autofill)
- `src/app/checkout/confirmation/[orderId]/page.tsx` — Order confirmation page
- `src/app/how-it-works/page.tsx` — Single-page explainer of the ranking algorithm (linked from the Taste panel)
- `src/components/InfiniteProductGrid.tsx` — `IntersectionObserver`-based infinite scroll via `/api/products`, with client-side taste re-ranking
- `src/components/Recommendations.tsx` — Taste-personalized recommendation strip; supports excluding multiple SKUs and grid/list layouts (used on product pages and checkout)
- `src/components/TasteDebugWidget.tsx` — Top-right taste profile inspector with a link to **How it works**
- `src/app/api/products/route.ts` — Paginated product JSON endpoint
- `src/app/api/cart/route.ts` — Cart + checkout operations via Crystallize Shop Cart / Order APIs (`add`, `remove`, `checkout`)
- `src/app/api/recommendations/route.ts` — Returns the catalog for client-side re-ranking, with a comma-separated `exclude` list
- `src/app/api/co-purchase/route.ts` — Serves the co-purchase graph to the client for vector expansion

### Layer 3: Client-Side Taste Engine (Vector Similarity)

When you add a product to your cart, the system builds a **taste profile** in localStorage — sparse attribute vectors keyed by **artist** and **subgenre**:

```json
{
  "artists": { "Deep Purple": 2, "Black Sabbath": 1 },
  "genres": { "psychedelic-rock": 2, "heavy-metal": 1 }
}
```

#### From flat scalars to vector cosine similarity

The previous version used a flat scalar boost (`artistMatch × 2 + genreMatch × 1`) — essentially a dot product with no normalization. This breaks down when you need to express *distance* between multi-dimensional tastes. For example, a user who bought both Funk and Disco should be "closer" to a Funk-Disco crossover artist than to a pure Metal artist — but a flat weighted sum can't express that geometric relationship.

Now both the **user profile** and each **product** are represented as sparse vectors in the same feature space:

```
User profile vector:   { "artist:Deep Purple": 4, "artist:Black Sabbath": 2, "genre:psychedelic-rock": 2, "genre:heavy-metal": 1 }
Product vector:        { "artist:Deep Purple": 2, "genre:hard-rock": 1 }
```

The similarity between them is **cosine similarity** — the cosine of the angle between the two vectors in high-dimensional space:

$$\text{similarity} = \frac{\vec{u} \cdot \vec{p}}{|\vec{u}| \cdot |\vec{p}|}$$

This naturally handles:
- **Multi-dimensional distance**: a user with taste spread across Funk + Disco + Soul is geometrically closer to a Funk-Soul product than to a Metal product
- **Magnitude invariance**: a power user with 50 interactions and a new user with 3 interactions are compared by *direction* (taste shape), not raw counts
- **Cluster discovery**: products with similar co-purchase neighborhoods end up with similar vectors, forming natural clusters

#### Co-purchase graph expansion

The co-purchase data from the pipeline is loaded client-side via `/api/co-purchase`. When building a product's feature vector, we expand it through the co-purchase graph:

```
productVector("Abbey Road") = {
  "artist:The Beatles": 2.0,        ← direct artist
  "genre:pop-rock": 1.0,            ← direct genre
  "artist:John Lennon": 0.7,        ← co-purchased neighbor (Jaccard × decay × weight)
  "artist:Pink Floyd": 0.4,         ← co-purchased neighbor
}
```

This means products frequently bought together develop overlapping vector representations, even if they don't share the same artist or genre — they form **co-purchase clusters**. A user who bought "Abbey Road" will see higher similarity scores for products in that cluster.

#### Time-decay weighting

Taste profiles are ephemeral — what you added to cart yesterday matters more than what you browsed three months ago. Each interaction's contribution to the profile vector is scaled by an **exponential decay** function:

$$w(t) = e^{-\lambda t} \quad \text{where } \lambda = \frac{\ln 20}{6} \approx 0.5$$

| Age | Weight | Effect |
|-----|--------|--------|
| Now | 100% | Full influence |
| 1 month | ~61% | Strong signal |
| 2 months | ~37% | Moderate |
| 3 months | ~22% | Fading |
| 4 months | ~14% | Weak |
| 6 months | 5% → 0% | Drops off, then pruned |

When building the profile vector, each item's artist and genre dimensions are multiplied by its decay weight instead of contributing a flat +1. This means:
- **Recent purchases dominate**: your last few adds steer recommendations immediately
- **Old signals fade gracefully**: a Funk binge from 4 months ago still has faint influence but won't overpower today's Techno session
- **Vector direction shifts over time**: even without new interactions, the profile vector gradually rotates toward your most recent taste

Items older than 6 months are treated as fully decayed (weight = 0) and have no influence on the vector.

The final score blends pre-computed relevance with real-time vector similarity:

```
finalScore = relevanceScore + 0.3 × cosineSimilarity(profileVec, productVec)
```

Products that match your taste get a **★ For you** badge and a subtle crimson ring. This runs entirely client-side — the co-purchase graph is fetched once on mount, and all re-ranking is instant.

- `src/lib/taste.ts` — Vector math: `cosineSimilarity()`, `profileToVector()`, `productToVector()`, `computeBoost()`, `rerankProducts()`, co-purchase graph expansion

## Storefront Flow

```
Browse  →  Product page  →  Add to cart  →  Cart drawer  →  /checkout  →  /checkout/confirmation/[orderId]
                                                          │
                          (split view: live recommendations │  order summary + email-first form)
```

The checkout page renders the same `cart` state as the drawer, so adding a record from the recommendations panel updates the order summary inline — no drawer, no back-and-forth. Email is the first form field with `autocomplete="email"` and `autoFocus` so password managers and browser autofill light up immediately.

A dedicated **How it works** page at `/how-it-works` is linked from the Taste panel header and serves as a one-screen pitch of the ranking algorithm — useful as a backdrop for customer conversations.

## The Ranking Algorithm in Detail

### What Claude Sees

Each batch prompt contains up to 50 products with:

```
1. SKU: abc123 | "Abbey Road" | Artist: The Beatles | $29.99 | carts: 12, orders: 3, conv: 25%
   Original pressing of the iconic 1969 album...
   Bought together with: "Let It Be" (8× co-carted, J=0.42), "Dark Side of the Moon" (5× co-carted, J=0.28)
```

The prompt instructs Claude to act as a **music merchandising expert** and score each product 0.0–1.0 based on:

| Factor | What it measures |
|--------|-----------------|
| **Genre fit** | How well the record represents the category being browsed |
| **Artist reputation** | Influence, recognition, and legacy in the genre |
| **Price reasonableness** | Whether the price is fair for the format ($0 = penalized) |
| **Purchase signals** | Higher cart/order counts = proven demand from real buyers |
| **Co-purchase patterns** | Products frequently bought together indicate complementary appeal — boost items that cluster with other popular items |
| **Description quality** | Completeness and quality of the product description |

Claude returns a JSON array with `score` and `reason` per product. The reason is stored alongside the score for transparency.

### Scoring Pipeline

```
                    ┌─────────────────────┐
  Product metadata  │ name, artist,       │
  (from Crystallize)│ price, description  │
                    └────────┬────────────┘
                             │
                             ▼
                    ┌─────────────────────┐
  Behavioral data   │ carts: 12           │   joined by SKU
  (from signals)    │ orders: 3           │──────────────────┐
                    │ conv: 25%           │                  │
                    └─────────────────────┘                  │
                                                             │
                    ┌─────────────────────┐                  │
  Co-purchase data  │ bought with: Let    │                  │
  (from signals)    │ It Be (J=0.42)...   │─────────────────▶│
                    └─────────────────────┘                  │
                                                             ▼
                                                   ┌─────────────────┐
                                                   │ Claude prompt   │
                                                   │ (batch of 50)   │
                                                   └────────┬────────┘
                                                           │
                                                           ▼
                                                   ┌─────────────────┐
                                                   │ relevanceScore  │
                                                   │ 0.0 – 1.0       │
                                                   │ + reasoning     │
                                                   └────────┬────────┘
                                                           │
                          ┌────────────────────────────────┘
                          ▼
               ┌───────────────────────┐
               │ Client-side cosine    │
               │ similarity            │
               │                       │
               │ profileVec = taste    │←── co-purchase graph
               │ productVec = item     │    (vector expansion)
               │   + co-purchase       │
               │   neighbors           │
               │                       │
               │ final = relevance     │
               │ + 0.3 × cos(p, u)     │
               └───────────────────────┘
```

### Design Decisions

- **Offline-first**: Rankings are computed once and served as static JSON. No LLM calls at runtime = no latency, no rate limits, no cost per page view.
- **Batch size of 50**: Balances prompt quality (Claude can reason about enough products for relative ranking) vs token cost and context limits.
- **Cosine similarity over flat scalars**: The old approach (`artistMatch × 2 + genreMatch × 1`) was a flat weighted sum — basically a dot product with no normalization. It couldn't express that a Funk+Disco user is "closer" to a Funk-Disco crossover than to Metal. Cosine similarity operates on the angle between vectors in high-dimensional feature space, which naturally handles multi-dimensional proximity and is scale-invariant (a power user with 50 adds and a new user with 3 get compared by taste *direction*, not volume).
- **Co-purchase graph expansion**: Products frequently bought together develop overlapping vectors even if they share no artist/genre. This creates emergent clusters from buying patterns — a form of item-based collaborative filtering without needing matrix factorization.
- **Jaccard for co-purchase similarity**: Jaccard (intersection / union of cart sets) is preferred over raw co-occurrence counts because it normalizes for popularity. Two niche products appearing together in 3 out of 4 carts (J=0.75) is a stronger signal than two bestsellers appearing together in 10 out of 100 carts (J=0.10).
- **0.3 taste weight**: Taste nudges rather than dominates — 70% of the final score comes from the pre-computed relevance, 30% from personalization. This preserves curation quality while surfacing personal favorites.
- **2× artist weight**: Artist affinity is a stronger purchase predictor than genre affinity — if you bought one Black Sabbath record, you're more likely to buy another than just any Heavy Metal record.
- **Category-sharded files**: Each genre/subgenre is a separate file. This enables incremental re-ranking (re-rank only Rock) without reprocessing the entire catalog.

## Ideas for Improvement

### Short-term Enhancements

1. **Implicit signals beyond cart adds** — Track product views, time on page, and scroll depth. A product you stared at for 30 seconds but didn't buy is still a signal. Weight: views < cart adds < purchases.

2. **Decay / recency weighting** — Current signals treat a cart from 6 months ago the same as one from yesterday. Apply exponential time decay (e.g. half-life of 14 days) so rankings reflect current demand.

3. **"Frequently bought together" UI** — The co-purchase graph is computed and available. Surface it as a visible recommendation section on product pages — show the top 3-5 most co-purchased items.

4. **A/B test the taste weight** — The 0.3 blend factor is a guess. Instrument click-through rates for different weights (0.1, 0.3, 0.5) and converge on what actually drives conversions.

5. **Negative signals** — Cart removals and abandoned carts with specific items are negative signals that the current system doesn't use to penalize products.

6. **Claude reasoning as a feature** — The `reasoning` field is stored but not displayed. Show it as a tooltip or "Why this is ranked high" explainer to build user trust.

### What Production Recommendation Engines Use

| Technique | Used by | How it works | Status here |
|-----------|---------|-------------|-------------|
| **Collaborative filtering** | Amazon, Netflix, Spotify | "Users who liked X also liked Y" — builds a user×item interaction matrix and finds similar users/items via matrix factorization or nearest neighbors. | **Partially implemented** — co-purchase graph (Jaccard similarity) is a form of item-based CF. Not yet doing user-based CF (requires user IDs across sessions). |
| **Content-based filtering** | Spotify (audio features), YouTube | Represent items as feature vectors and recommend items similar to what the user has interacted with. | **Implemented** — artist/genre sparse vectors with cosine similarity. Could add more dimensions (year, label, format, price range). |
| **Hybrid models** | Netflix, Spotify | Combine collaborative + content-based. Often two-stage: candidate generation (fast) → ranking (precise). | **Implemented** — Claude does the offline ranking stage, cosine similarity + co-purchase graph does real-time re-ranking combining both CF and content-based signals. |
| **Embedding-based retrieval (ANN)** | Spotify (tracks), Pinterest (pins), Google | Embed items and users into a shared vector space. Retrieve nearest neighbors via ANN search. | Medium — the sparse vectors are a step toward this. Dense embeddings (via a dedicated model or TF-IDF→SVD) would enable "more like this" and cross-genre discovery. |
| **Bandit / explore-exploit** | Stitch Fix, news feeds | Multi-armed bandit algorithms (Thompson sampling, UCB) balance exploit (known good) with explore (uncertain) to gather signal. | Not yet — current system is pure exploit. Adding exploration would fix cold-start for new products. |
| **Learning to Rank (LTR)** | Google Search, Airbnb, Etsy | Train a gradient-boosted model (LambdaMART, XGBoost) on features with click/purchase labels. | Not yet — requires logging click-through data. The features already exist (price, signals, genre, artist, co-purchase). |
| **Session-based models** | E-commerce (YOOCHOOSE) | RNNs or Transformers that model the sequence of items viewed/carted in a session. | Not yet — needs clickstream logging. |
| **Graph neural networks** | Pinterest (PinSage), Uber Eats | Model the catalog as a graph, learn node embeddings. | Low priority — overkill for ~4.6k items. The co-purchase graph is a simpler alternative. |

### Highest-Impact Next Steps

1. **Explore-exploit for new products** — New products with zero purchase data get mediocre scores. Implement Thompson sampling: occasionally boost uncertain products into high slots, measure response, update confidence bounds.

2. **Dense embeddings** — Convert sparse taste/product vectors into dense embeddings (TF-IDF → SVD, or use a model like all-MiniLM-L6-v2 on product descriptions). This would enable true "more like this" nearest-neighbor search across the catalog.

3. **Feedback loop** — Log which ranked products actually get clicked/carted/purchased. Use this as training data for an LTR model that can eventually replace or augment the Claude ranking step with a model trained on your own data.

4. **Multi-hop graph walks** — Currently co-purchase expansion is 1-hop (direct neighbors). A 2-hop walk (friends-of-friends in the purchase graph) would discover deeper clusters, especially useful for niche products.

## Tech Stack

- **Next.js 16** — App Router, React 19, Turbopack
- **Tailwind CSS v4** — Dark brutalist rock aesthetic, Bebas Neue + DM Sans typography
- **Crystallize** — Headless PIM (tenant: `furnitut`), Discovery API, Shop Cart API
- **Anthropic Claude Sonnet 4.6** — Semantic ranking with behavioral signal fusion
- **@crystallize/js-api-client** — JWT-managed Shop Cart API calls
- **Client-side taste engine** — Sparse vector cosine similarity (artist × genre × co-purchase), localStorage persistence, real-time re-ranking

## Getting Started

### Prerequisites

Create `.env.local` with:

```
CRYSTALLIZE_ACCESS_TOKEN_ID=...
CRYSTALLIZE_ACCESS_TOKEN_SECRET=...
ANTHROPIC_API_KEY=...
```

### Run the Pipeline

```bash
# Index all products from Crystallize
npx tsx scripts/index-products.ts

# Collect cart behavioral signals
npx tsx scripts/collect-signals.ts

# Generate AI rankings (all genres)
npx tsx scripts/generate-rankings.ts

# Or rank only Rock subcategories
npx tsx scripts/generate-rankings.ts rock
```

Or run all three in sequence:

```bash
npm run pipeline
```

### Start the Storefront

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The root shows Rock subcategories (Alternative Rock, Punk, Heavy Metal, etc.) with AI-ranked products and infinite scroll.

## Project Structure

```
vinyl-store/
├── data/
│   ├── categories/       # Raw product shards (from indexer)
│   ├── rankings/         # Claude-ranked shards
│   └── signals.json      # Behavioral signal data
├── scripts/
│   ├── index-products.ts
│   ├── collect-signals.ts
│   └── generate-rankings.ts
├── src/
│   ├── app/
│   │   ├── [[...segments]]/page.tsx        # Main storefront page
│   │   ├── product/[sku]/page.tsx          # Product detail
│   │   ├── checkout/page.tsx               # Split-view checkout
│   │   ├── checkout/confirmation/[orderId]/page.tsx
│   │   ├── how-it-works/page.tsx           # Algorithm pitch page
│   │   └── api/
│   │       ├── cart/route.ts               # Cart + checkout operations
│   │       ├── products/route.ts           # Paginated product API
│   │       ├── recommendations/route.ts    # Catalog for client re-ranking
│   │       └── co-purchase/route.ts        # Co-purchase graph
│   ├── components/
│   │   ├── InfiniteProductGrid.tsx         # Infinite scroll + taste re-ranking
│   │   ├── ProductCard.tsx                 # Product card with ★ For you badge
│   │   ├── Recommendations.tsx             # Taste-personalized strip
│   │   ├── TasteDebugWidget.tsx            # Top-right taste inspector
│   │   ├── GenreNav.tsx                    # Subcategory navigation
│   │   ├── Breadcrumbs.tsx
│   │   ├── CartDrawer.tsx                  # Slide-out cart
│   │   ├── CartButton.tsx
│   │   ├── CartProvider.tsx                # Cart context + state
│   │   └── AddToCartButton.tsx             # Records taste on add
│   └── lib/
│       ├── data.ts                         # Data layer (file → memory)
│       ├── crystallize-client.ts           # Shop Cart + Order API helpers
│       └── taste.ts                        # Client-side taste engine
└── .env.local
```
