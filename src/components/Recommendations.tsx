"use client";

import { useEffect, useState, useMemo } from "react";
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

const DEFAULT_REC_COUNT = 10;

export function Recommendations({
  excludeSku,
  excludeSkus,
  count = DEFAULT_REC_COUNT,
  layout = "grid",
  heading,
}: {
  excludeSku?: string;
  excludeSkus?: string[];
  count?: number;
  layout?: "grid" | "list";
  heading?: string;
}) {
  const [allProducts, setAllProducts] = useState<RankedProduct[]>([]);
  const [taste, setTaste] = useState<TasteProfile>({ artists: {}, genres: {} });
  const [loaded, setLoaded] = useState(false);

  const excludeKey = (excludeSkus && excludeSkus.length > 0)
    ? excludeSkus.join(",")
    : (excludeSku ?? "");

  useEffect(() => {
    setTaste(getTasteProfile());
    const onUpdate = () => setTaste(getTasteProfile());
    window.addEventListener(TASTE_EVENT, onUpdate);
    return () => window.removeEventListener(TASTE_EVENT, onUpdate);
  }, []);

  // Load co-purchase graph once
  useEffect(() => {
    fetch("/api/co-purchase")
      .then((r) => r.json())
      .then((data) => setCoPurchaseData(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch(`/api/recommendations?exclude=${encodeURIComponent(excludeKey)}`)
      .then((r) => r.json())
      .then((data) => {
        setAllProducts(data.products);
        setLoaded(true);
      });
  }, [excludeKey]);

  const recommendations = useMemo(() => {
    if (allProducts.length === 0) return [];
    return rerankProducts(allProducts, taste).slice(0, count);
  }, [allProducts, taste, count]);

  const hasTaste =
    Object.keys(taste.artists).length > 0 ||
    Object.keys(taste.genres).length > 0;

  if (!loaded) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-5 h-5 border-2 border-zinc-700 border-t-crimson rounded-full animate-spin" />
      </div>
    );
  }

  if (recommendations.length === 0) return null;

  const gridClasses =
    layout === "list"
      ? "grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4"
      : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4";

  const headingText =
    heading ?? (hasTaste ? "Recommended for you" : "You might also like");

  return (
    <div>
      <h2 className="font-display text-2xl sm:text-3xl uppercase tracking-wide text-zinc-100 mb-6">
        {headingText}
      </h2>
      <div className={gridClasses}>
        {recommendations.map((product, i) => (
          <ProductCard
            key={product.sku}
            product={product}
            index={i}
            boosted={hasTaste && computeBoost(product, taste) > 0}
            taste={hasTaste ? taste : undefined}
          />
        ))}
      </div>
    </div>
  );
}
