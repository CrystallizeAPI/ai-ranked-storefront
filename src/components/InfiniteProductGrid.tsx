"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import type { RankedProduct } from "@/lib/data";
import { ProductCard } from "./ProductCard";
import {
  rerankProducts,
  computeBoost,
  getTasteProfile,
  setCoPurchaseData,
  TASTE_EVENT,
  type TasteProfile,
} from "@/lib/taste";

const PAGE_SIZE = 25;

export function InfiniteProductGrid({
  initialProducts,
  totalHits,
  initialHasMore,
  segments,
}: {
  initialProducts: RankedProduct[];
  totalHits: number;
  initialHasMore: boolean;
  segments: string[];
}) {
  const [products, setProducts] = useState(initialProducts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [taste, setTaste] = useState<TasteProfile>({ artists: {}, genres: {} });
  const sentinelRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef(initialProducts.length);

  // Load taste on mount + listen for updates from addToCart
  useEffect(() => {
    setTaste(getTasteProfile());
    const onUpdate = () => setTaste(getTasteProfile());
    window.addEventListener(TASTE_EVENT, onUpdate);
    return () => window.removeEventListener(TASTE_EVENT, onUpdate);
  }, []);

  // Load co-purchase graph once (used for vector similarity expansion)
  useEffect(() => {
    fetch("/api/co-purchase")
      .then((r) => r.json())
      .then((data) => setCoPurchaseData(data))
      .catch(() => {}); // graceful — taste still works without it
  }, []);

  // Reset when segments change (navigating to a different category)
  useEffect(() => {
    setProducts(initialProducts);
    setHasMore(initialHasMore);
    skipRef.current = initialProducts.length;
  }, [initialProducts, initialHasMore]);

  // Derive display order from raw products + taste profile
  const displayProducts = useMemo(
    () => rerankProducts(products, taste),
    [products, taste],
  );

  const hasTasteData =
    Object.keys(taste.artists).length > 0 ||
    Object.keys(taste.genres).length > 0;

  const loadMore = useCallback(async () => {
    if (loading || !hasMore) return;
    setLoading(true);

    const params = new URLSearchParams({
      segments: segments.join("/"),
      skip: String(skipRef.current),
    });

    try {
      const res = await fetch(`/api/products?${params}`);
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();

      setProducts((prev) => [...prev, ...data.products]);
      setHasMore(data.hasMore);
      skipRef.current += data.products.length;
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, segments]);

  // Intersection observer on sentinel element
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMore]);

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {displayProducts.map((product, i) => (
          <ProductCard
            key={product.sku}
            product={product}
            index={i}
            boosted={hasTasteData && computeBoost(product, taste) > 0}
            taste={hasTasteData ? taste : undefined}
          />
        ))}
      </div>

      {/* Stats */}
      <div className="pt-8 text-center">
        <p className="text-xs tracking-[0.15em] uppercase text-zinc-600">
          {products.length} of {totalHits} records
        </p>
      </div>

      {/* Sentinel / loader */}
      {hasMore && (
        <div ref={sentinelRef} className="flex justify-center py-10">
          {loading && (
            <div className="flex items-center gap-3">
              <div className="w-5 h-5 border-2 border-zinc-700 border-t-crimson rounded-full animate-spin" />
              <span className="text-xs tracking-[0.15em] uppercase text-zinc-500">
                Loading more
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
