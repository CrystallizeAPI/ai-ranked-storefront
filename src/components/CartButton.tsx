"use client";

import { useCart } from "./CartProvider";

export function CartButton() {
  const { toggleCart, itemCount } = useCart();

  return (
    <button
      onClick={toggleCart}
      className="relative p-3 border border-zinc-800 hover:border-crimson bg-transparent hover:bg-crimson/10 transition-all duration-200 group"
      aria-label="Open cart"
    >
      <svg
        className="w-5 h-5 text-zinc-400 group-hover:text-zinc-100 transition-colors"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"
        />
      </svg>
      {itemCount > 0 && (
        <span className="absolute -top-2 -right-2 bg-crimson text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center animate-pulse-badge">
          {itemCount}
        </span>
      )}
    </button>
  );
}
