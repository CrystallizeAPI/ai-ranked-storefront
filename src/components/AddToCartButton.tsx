"use client";

import { useCart } from "./CartProvider";
import { recordTaste } from "@/lib/taste";

export function AddToCartButton({
  sku,
  price,
  artist,
  productPath,
  productName,
}: {
  sku: string;
  price: number;
  artist?: string;
  productPath?: string;
  productName?: string;
}) {
  const { addToCart, loadingSku } = useCart();
  const isLoading = loadingSku === sku;

  if (price <= 0) return null;

  const handleClick = () => {
    addToCart(sku);
    if (artist || productPath) {
      recordTaste(artist ?? "", productPath ?? "", sku, productName);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isLoading}
      className="mt-3 w-full py-2.5 text-[11px] font-display uppercase tracking-[0.2em]
        border border-zinc-700 text-zinc-300
        hover:border-crimson hover:bg-crimson hover:text-white
        active:scale-[0.97]
        transition-all duration-200
        disabled:opacity-40 disabled:cursor-not-allowed"
    >
      {isLoading ? (
        <span className="flex items-center justify-center gap-2">
          <span className="w-3 h-3 border border-zinc-500 border-t-zinc-200 rounded-full animate-spin" />
          Adding
        </span>
      ) : "Add to Cart"}
    </button>
  );
}
