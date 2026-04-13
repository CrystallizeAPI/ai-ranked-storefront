"use client";

const STORAGE_KEY = "vinyl-taste";
export const TASTE_EVENT = "taste-updated";

// ---------------------------------------------------------------------------
// Taste profile — sparse multi-dimensional vector
// ---------------------------------------------------------------------------
// Each dimension is a named feature (artist, genre, co-purchased SKU).
// Values are interaction counts, normalized to unit vectors for comparison.

export interface TasteItem {
  sku: string;
  name: string;
  artist: string;
  genre: string | null;
  addedAt: string;
}

export interface TasteProfile {
  artists: Record<string, number>;
  genres: Record<string, number>;
  items?: TasteItem[];
}

function emptyProfile(): TasteProfile {
  return { artists: {}, genres: {}, items: [] };
}

export function getTasteProfile(): TasteProfile {
  if (typeof window === "undefined") return emptyProfile();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

function saveProfile(profile: TasteProfile): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  window.dispatchEvent(new Event(TASTE_EVENT));
}

export function recordTaste(artist: string, productPath: string, sku?: string, productName?: string): void {
  const profile = getTasteProfile();

  if (artist) {
    profile.artists[artist] = (profile.artists[artist] ?? 0) + 1;
  }

  const genre = extractSubgenre(productPath);
  if (genre) {
    profile.genres[genre] = (profile.genres[genre] ?? 0) + 1;
  }

  if (!profile.items) profile.items = [];
  profile.items.push({
    sku: sku ?? "",
    name: productName ?? "",
    artist,
    genre,
    addedAt: new Date().toISOString(),
  });

  saveProfile(profile);
}

export function clearTasteProfile(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(TASTE_EVENT));
}

/** Pull subgenre slug from a product path like /entertainment/vinyl/rock/punk/slug */
export function extractSubgenre(productPath: string): string | null {
  const parts = productPath.split("/").filter(Boolean);
  // [entertainment, vinyl, genre, subgenre, product-slug]
  return parts.length >= 4 ? parts[3] : null;
}

function hasTaste(profile: TasteProfile): boolean {
  return (
    Object.keys(profile.artists).length > 0 ||
    Object.keys(profile.genres).length > 0
  );
}

// ---------------------------------------------------------------------------
// Vector math — cosine similarity over sparse feature vectors
// ---------------------------------------------------------------------------
// Instead of a flat scalar boost, we represent both the user's taste and each
// product as sparse vectors in the same feature space, then compute the cosine
// of the angle between them. This naturally handles multi-dimensional distance:
// a user who bought Funk + Disco is "closer" to a Funk-Disco crossover artist
// than to a pure Metal artist — something the old flat weight couldn't express.

type SparseVec = Record<string, number>;

function dot(a: SparseVec, b: SparseVec): number {
  let sum = 0;
  for (const key in a) {
    if (key in b) sum += a[key] * b[key];
  }
  return sum;
}

function magnitude(v: SparseVec): number {
  let sum = 0;
  for (const key in v) sum += v[key] * v[key];
  return Math.sqrt(sum);
}

function cosineSimilarity(a: SparseVec, b: SparseVec): number {
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  return dot(a, b) / (magA * magB);
}

// ---------------------------------------------------------------------------
// Co-purchase graph — loaded once from the pre-computed signals
// ---------------------------------------------------------------------------

export interface CoPurchasePair {
  sku: string;
  coCartCount: number;
  jaccard: number;
}

export type CoPurchaseMap = Record<string, CoPurchasePair[]>;

let _coPurchase: CoPurchaseMap | null = null;

export function setCoPurchaseData(data: CoPurchaseMap): void {
  _coPurchase = data;
}

export function getCoPurchaseData(): CoPurchaseMap | null {
  return _coPurchase;
}

// ---------------------------------------------------------------------------
// Product → feature vector
// ---------------------------------------------------------------------------
// Builds a sparse vector for a product in the same space as the user profile.
// Dimensions: "artist:<name>" weighted 2×, "genre:<slug>" weighted 1×.
// If co-purchase data is available, we also add "artist:<coArtist>" dimensions
// (weighted by Jaccard similarity) so that products cluster by buying patterns.

const ARTIST_WEIGHT = 2;
const GENRE_WEIGHT = 1;
const CO_PURCHASE_DECAY = 0.5; // how much co-purchase neighbors contribute

// ---------------------------------------------------------------------------
// Time-decay weighting — exponential decay over 6 months
// ---------------------------------------------------------------------------
// w(t) = e^{-λt} where t = months since interaction.
// λ = ln(20)/6 ≈ 0.4998 → last month ≈ 1.0, month 6 ≈ 0.05
const DECAY_LAMBDA = Math.log(20) / 6;
const DECAY_HORIZON_MS = 6 * 30 * 24 * 60 * 60 * 1000; // ~6 months in ms

export function decayWeight(addedAt: string): number {
  const ageMs = Date.now() - new Date(addedAt).getTime();
  if (ageMs <= 0) return 1;
  if (ageMs >= DECAY_HORIZON_MS) return 0;
  const months = ageMs / (30 * 24 * 60 * 60 * 1000);
  return Math.exp(-DECAY_LAMBDA * months);
}

function productToVector(
  product: { artist: string; path: string; sku?: string },
  coPurchaseMap: CoPurchaseMap | null,
  artistBySku: Map<string, string> | null,
): SparseVec {
  const vec: SparseVec = {};

  if (product.artist) {
    vec[`artist:${product.artist}`] = ARTIST_WEIGHT;
  }

  const genre = extractSubgenre(product.path);
  if (genre) {
    vec[`genre:${genre}`] = GENRE_WEIGHT;
  }

  // Expand via co-purchase graph: products frequently bought together
  // inject each other's artist/genre dimensions (weighted by Jaccard)
  if (coPurchaseMap && product.sku && artistBySku) {
    const neighbors = coPurchaseMap[product.sku];
    if (neighbors) {
      for (const neighbor of neighbors) {
        const neighborArtist = artistBySku.get(neighbor.sku);
        if (neighborArtist) {
          const key = `artist:${neighborArtist}`;
          vec[key] = (vec[key] ?? 0) + neighbor.jaccard * CO_PURCHASE_DECAY * ARTIST_WEIGHT;
        }
      }
    }
  }

  return vec;
}

// ---------------------------------------------------------------------------
// Profile → feature vector
// ---------------------------------------------------------------------------

function profileToVector(profile: TasteProfile): SparseVec {
  const vec: SparseVec = {};

  // If we have timestamped items, use per-item exponential decay weights
  if (profile.items && profile.items.length > 0) {
    for (const item of profile.items) {
      const w = decayWeight(item.addedAt);
      if (w <= 0) continue;
      if (item.artist) {
        const key = `artist:${item.artist}`;
        vec[key] = (vec[key] ?? 0) + w * ARTIST_WEIGHT;
      }
      if (item.genre) {
        const key = `genre:${item.genre}`;
        vec[key] = (vec[key] ?? 0) + w * GENRE_WEIGHT;
      }
    }
  } else {
    // Legacy profiles without items — use raw counts (no decay)
    for (const [artist, count] of Object.entries(profile.artists)) {
      vec[`artist:${artist}`] = count * ARTIST_WEIGHT;
    }
    for (const [genre, count] of Object.entries(profile.genres)) {
      vec[`genre:${genre}`] = count * GENRE_WEIGHT;
    }
  }

  return vec;
}

// ---------------------------------------------------------------------------
// Public API — computeBoost & rerankProducts
// ---------------------------------------------------------------------------

/** Compute cosine similarity between a product and the taste profile (0–1). */
export function computeBoost(
  product: { artist: string; path: string; sku?: string },
  profile: TasteProfile,
): number {
  const profileVec = profileToVector(profile);
  const productVec = productToVector(product, _coPurchase, _artistBySku);
  return cosineSimilarity(profileVec, productVec);
}

// ---------------------------------------------------------------------------
// Debug info — full scoring breakdown for the hover overlay
// ---------------------------------------------------------------------------

export interface ScoringDebug {
  relevanceScore: number;
  similarity: number;
  boostContribution: number; // BOOST_WEIGHT * similarity
  finalScore: number;        // relevanceScore + boostContribution
  profileDimensions: { key: string; value: number }[];
  productDimensions: { key: string; value: number }[];
  matchingDimensions: { key: string; profileVal: number; productVal: number }[];
  coPurchaseNeighbors: number;
}

export function getScoringDebug(
  product: { artist: string; path: string; sku?: string; relevanceScore: number },
  profile: TasteProfile,
): ScoringDebug {
  const profileVec = profileToVector(profile);
  const productVec = productToVector(product, _coPurchase, _artistBySku);
  const similarity = cosineSimilarity(profileVec, productVec);
  const boostContribution = BOOST_WEIGHT * similarity;

  const profileDimensions = Object.entries(profileVec)
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value);

  const productDimensions = Object.entries(productVec)
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => b.value - a.value);

  const matchingDimensions: ScoringDebug["matchingDimensions"] = [];
  for (const key in productVec) {
    if (key in profileVec) {
      matchingDimensions.push({ key, profileVal: profileVec[key], productVal: productVec[key] });
    }
  }

  const coPurchaseNeighbors = _coPurchase && product.sku
    ? (_coPurchase[product.sku]?.length ?? 0)
    : 0;

  return {
    relevanceScore: product.relevanceScore,
    similarity,
    boostContribution,
    finalScore: product.relevanceScore + boostContribution,
    profileDimensions,
    productDimensions,
    matchingDimensions,
    coPurchaseNeighbors,
  };
}

/** Re-sort products by relevanceScore + taste similarity.  Pure, no side-effects. */
const BOOST_WEIGHT = 0.3;

// Cache artist lookup built from current product set
let _artistBySku: Map<string, string> | null = null;

export function rerankProducts<
  T extends { artist: string; path: string; relevanceScore: number; sku?: string },
>(products: T[], profile: TasteProfile): T[] {
  if (!hasTaste(profile)) return products;

  // Build artist-by-SKU lookup from the current product set for co-purchase expansion
  _artistBySku = new Map();
  for (const p of products) {
    if (p.sku && p.artist) _artistBySku.set(p.sku, p.artist);
  }

  const profileVec = profileToVector(profile);

  const scored = products.map((product) => {
    const productVec = productToVector(product, _coPurchase, _artistBySku);
    const similarity = cosineSimilarity(profileVec, productVec);
    return { product, similarity };
  });

  return scored
    .sort((a, b) => {
      const finalA =
        a.product.relevanceScore + BOOST_WEIGHT * a.similarity;
      const finalB =
        b.product.relevanceScore + BOOST_WEIGHT * b.similarity;
      return finalB - finalA;
    })
    .map((s) => s.product);
}
