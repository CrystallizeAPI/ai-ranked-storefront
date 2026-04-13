"use client";

import { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import type { RankedProduct } from "@/lib/data";
import { AddToCartButton } from "./AddToCartButton";
import { getScoringDebug, type TasteProfile } from "@/lib/taste";

// ---------------------------------------------------------------------------
// Mini bar chart — one horizontal bar with animated fill
// ---------------------------------------------------------------------------
function ScoreBar({ label, value, max = 1, color = "bg-crimson" }: {
  label: string;
  value: number;
  max?: number;
  color?: string;
}) {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="text-[9px] text-zinc-500 uppercase tracking-wider w-[72px] shrink-0 text-right">
        {label}
      </span>
      <div className="flex-1 h-[6px] bg-zinc-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color} debug-bar-fill`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] font-mono text-zinc-400 w-[36px] tabular-nums">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dimension pill — shows a matching vector dimension
// ---------------------------------------------------------------------------
function DimensionPill({ dim }: { dim: string }) {
  const [kind, name] = dim.split(":");
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/50 text-[8px] uppercase tracking-wider">
      <span className="text-zinc-600">{kind}</span>
      <span className="text-zinc-300">{name}</span>
    </span>
  );
}

export function ProductCard({
  product,
  index = 0,
  boosted = false,
  taste,
}: {
  product: RankedProduct;
  index?: number;
  boosted?: boolean;
  taste?: TasteProfile;
}) {
  const { name, sku, price, description, image, relevanceScore, artist, reasoning } = product;
  const staggerClass = `stagger-${Math.min(index + 1, 25)}`;

  const debug = useMemo(() => {
    if (!taste) return null;
    return getScoringDebug(product, taste);
  }, [product, taste]);

  return (
    <div
      className={`animate-fade-in-up ${staggerClass} group relative bg-surface rounded-lg overflow-hidden flex flex-col
        hover:bg-surface-hover transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)]
        ${boosted ? "ring-1 ring-crimson/40" : ""}`}
    >
      {/* Relevance score badge */}
      {relevanceScore != null && relevanceScore > 0 && (
        <div className="absolute top-2 right-2 z-10 bg-crimson/90 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tracking-wider uppercase">
          {Math.round(relevanceScore * 100)}
        </div>
      )}

      {/* Taste match badge */}
      {boosted && (
        <div className="absolute top-2 left-2 z-10 bg-white/10 backdrop-blur-sm text-crimson text-[9px] font-bold px-1.5 py-0.5 rounded tracking-wider uppercase">
          ★ For you
        </div>
      )}

      {/* ── Debug overlay (stops above the Add to Cart button) ── */}
      <Link
        href={`/product/${sku}`}
        className="absolute inset-x-0 top-0 bottom-12 z-20 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity duration-200 flex flex-col cursor-pointer"
      >
        <div className="absolute inset-0 bg-black/90 backdrop-blur-sm rounded-b-lg" />

        <div className="relative z-10 flex flex-col h-full p-3 overflow-y-auto debug-overlay-content">
          {/* Header */}
          <div className="flex items-center gap-1.5 mb-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-emerald-500">
              Ranking Debug
            </span>
          </div>

          {/* Score bars */}
          <div className="space-y-1.5 mb-3">
            <ScoreBar label="AI Score" value={relevanceScore} color="bg-crimson" />
            {debug && (
              <>
                <ScoreBar label="Cosine Sim" value={debug.similarity} color="bg-amber-500" />
                <ScoreBar label="Boost" value={debug.boostContribution} max={0.3} color="bg-violet-500" />
                <div className="h-px bg-zinc-800 my-1" />
                <ScoreBar label="Final" value={debug.finalScore} max={1.3} color="bg-emerald-500" />
              </>
            )}
            {!debug && (
              <div className="text-[9px] text-zinc-600 italic">Add items to cart to see taste vector</div>
            )}
          </div>

          {/* Matching dimensions */}
          {debug && debug.matchingDimensions.length > 0 && (
            <div className="mb-3">
              <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1">Vector Overlap</div>
              <div className="flex flex-wrap gap-1">
                {debug.matchingDimensions.map((d) => (
                  <DimensionPill key={d.key} dim={d.key} />
                ))}
              </div>
            </div>
          )}

          {/* Product vector */}
          {debug && debug.productDimensions.length > 0 && (
            <div className="mb-3">
              <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1">
                Product Vector
                {debug.coPurchaseNeighbors > 0 && (
                  <span className="text-violet-500 ml-1">+{debug.coPurchaseNeighbors} co-purchase</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {debug.productDimensions.slice(0, 6).map((d) => (
                  <span key={d.key} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-800/60 text-[8px] tracking-wider">
                    <span className="text-zinc-500">{d.key.split(":")[0]}:</span>
                    <span className="text-zinc-300">{d.key.split(":")[1]}</span>
                    <span className="text-zinc-600 font-mono">{d.value.toFixed(1)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* AI reasoning */}
          {reasoning && (
            <div className="mt-auto">
              <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1">Claude Reasoning</div>
              <p className="text-[10px] leading-relaxed text-zinc-400 line-clamp-3">
                &ldquo;{reasoning}&rdquo;
              </p>
            </div>
          )}

          {/* Formula */}
          <div className="mt-2 pt-2 border-t border-zinc-800">
            <p className="text-[8px] font-mono text-zinc-600 leading-relaxed">
              final = ai_score{debug ? ` (${relevanceScore.toFixed(2)})` : ""}
              {" + 0.3 × cosine_sim"}
              {debug ? ` (${debug.similarity.toFixed(2)})` : ""}
              {debug ? ` = ${debug.finalScore.toFixed(3)}` : ""}
            </p>
          </div>
        </div>
      </Link>

      <Link href={`/product/${sku}`} className="flex flex-col flex-1">
        <div className="relative aspect-square bg-zinc-900 overflow-hidden">
          {image ? (
            <Image
              src={image.url}
              alt={name}
              width={image.width}
              height={image.height}
              className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700 ease-out"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              {/* Vinyl placeholder */}
              <div className="relative w-20 h-20 group-hover:animate-vinyl-spin">
                <div className="absolute inset-0 rounded-full bg-zinc-800 border border-zinc-700" />
                <div className="absolute inset-[6px] rounded-full border border-zinc-700/50" />
                <div className="absolute inset-[12px] rounded-full border border-zinc-700/30" />
                <div className="absolute inset-[30px] rounded-full bg-zinc-700" />
                <div className="absolute inset-[36px] rounded-full bg-zinc-900" />
              </div>
            </div>
          )}
          {/* Dark gradient overlay on hover */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        </div>

        <div className="p-3 sm:p-4 flex flex-col flex-1">
          <h3 className="font-display text-base sm:text-lg uppercase leading-tight tracking-wide text-zinc-100 line-clamp-2">
            {name}
          </h3>
          {artist && (
            <p className="mt-0.5 text-xs text-crimson/80 tracking-wide uppercase truncate">{artist}</p>
          )}
          {description && (
            <p className="mt-1 text-xs text-zinc-500 line-clamp-2 leading-relaxed">{description}</p>
          )}
          <div className="mt-auto pt-3 flex items-end justify-between gap-2">
            {price > 0 ? (
              <span className="font-display text-xl text-zinc-100 tracking-wide">
                ${price.toFixed(2)}
              </span>
            ) : (
              <span className="text-xs text-zinc-600 italic uppercase tracking-wide">Price on request</span>
            )}
          </div>
        </div>
      </Link>

      <div className="relative z-30 px-3 sm:px-4 pb-3 sm:pb-4">
        <AddToCartButton sku={sku} price={price} artist={artist} productPath={product.path} productName={name} />
      </div>
    </div>
  );
}
