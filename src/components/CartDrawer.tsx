"use client";

import { useState } from "react";
import { useCart } from "./CartProvider";

export function CartDrawer() {
  const { cart, isOpen, isLoading, toggleCart, removeFromCart, updateQuantity, checkout } =
    useCart();
  const [showCheckout, setShowCheckout] = useState(false);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orderConfirmed, setOrderConfirmed] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 transition-opacity"
        onClick={toggleCart}
      />

      {/* Drawer */}
      <div className="fixed right-0 top-0 h-full w-full max-w-md bg-zinc-950 border-l border-zinc-800 shadow-2xl z-50 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-800">
          <h2 className="font-display text-2xl uppercase tracking-wider text-zinc-100">Your Cart</h2>
          <button
            onClick={toggleCart}
            className="p-2 border border-zinc-800 hover:border-zinc-600 transition-colors"
            aria-label="Close cart"
          >
            <svg
              className="w-4 h-4 text-zinc-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {!cart || cart.items.length === 0 ? (
            <div className="text-center py-20">
              <div className="relative w-20 h-20 mx-auto mb-6">
                <div className="absolute inset-0 rounded-full bg-zinc-900 border border-zinc-800" />
                <div className="absolute inset-[6px] rounded-full border border-zinc-800/50" />
                <div className="absolute inset-[12px] rounded-full border border-zinc-800/30" />
                <div className="absolute inset-[30px] rounded-full bg-zinc-800" />
                <div className="absolute inset-[36px] rounded-full bg-zinc-950" />
              </div>
              <p className="font-display text-lg uppercase tracking-wider text-zinc-600">Empty crate</p>
              <p className="text-xs text-zinc-700 mt-1">Add some records to get started</p>
            </div>
          ) : (
            <ul className="space-y-1">
              {cart.items.map((item) => {
                const sku = item.variant?.sku;
                const imageUrl =
                  item.variant?.images?.[0]?.variants?.[0]?.url ??
                  item.variant?.images?.[0]?.url;
                return (
                <li
                  key={sku}
                  className="flex gap-4 py-4 border-b border-zinc-800/60 last:border-0"
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-16 bg-zinc-900 flex-shrink-0 overflow-hidden border border-zinc-800">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700" />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm uppercase tracking-wide text-zinc-200 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5 font-medium">
                      ${item.price.gross.toFixed(2)}
                    </p>

                    {/* Quantity controls */}
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        onClick={() => updateQuantity(sku, item.quantity - 1)}
                        disabled={isLoading}
                        className="w-7 h-7 border border-zinc-800 hover:border-zinc-600 flex items-center justify-center text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-40 transition-colors"
                      >
                        −
                      </button>
                      <span className="text-xs font-display tracking-wider text-zinc-300 w-6 text-center">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(sku, item.quantity + 1)}
                        disabled={isLoading}
                        className="w-7 h-7 border border-zinc-800 hover:border-zinc-600 flex items-center justify-center text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-40 transition-colors"
                      >
                        +
                      </button>
                      <button
                        onClick={() => removeFromCart(sku)}
                        disabled={isLoading}
                        className="ml-auto text-zinc-600 hover:text-crimson transition-colors disabled:opacity-40"
                        aria-label="Remove item"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {cart && cart.items.length > 0 && !orderConfirmed && (
          <div className="border-t border-zinc-800 px-6 py-5 space-y-4">
            <div className="flex justify-between items-baseline">
              <span className="font-display text-lg uppercase tracking-wider text-zinc-400">Total</span>
              <span className="font-display text-2xl text-zinc-100 tracking-wide">
                ${cart.total.gross.toFixed(2)}
                {cart.total.currency && (
                  <span className="text-xs text-zinc-600 ml-1 tracking-wider">
                    {cart.total.currency}
                  </span>
                )}
              </span>
            </div>

            {showCheckout ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCheckoutError(null);
                  try {
                    const result = await checkout(email, firstName, lastName);
                    if (result.success) {
                      setOrderConfirmed(result.orderId ?? "confirmed");
                      setShowCheckout(false);
                      setEmail("");
                      setFirstName("");
                      setLastName("");
                    }
                  } catch (err: unknown) {
                    setCheckoutError(err instanceof Error ? err.message : "Checkout failed");
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2 
                      placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1">First name</label>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="John"
                      className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2 
                        placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1">Last name</label>
                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2 
                        placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                    />
                  </div>
                </div>

                {checkoutError && (
                  <p className="text-xs text-red-400">{checkoutError}</p>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setShowCheckout(false); setCheckoutError(null); }}
                    className="flex-1 py-3 font-display text-sm uppercase tracking-[0.25em]
                      border border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200
                      transition-all duration-200"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="flex-1 py-3 font-display text-sm uppercase tracking-[0.25em]
                      bg-crimson text-white hover:bg-crimson-dark
                      active:scale-[0.98]
                      transition-all duration-200
                      disabled:opacity-40"
                  >
                    {isLoading ? "Placing..." : "Place Order"}
                  </button>
                </div>
              </form>
            ) : (
              <button
                onClick={() => setShowCheckout(true)}
                disabled={isLoading}
                className="w-full py-3 font-display text-sm uppercase tracking-[0.25em]
                  bg-crimson text-white hover:bg-crimson-dark
                  active:scale-[0.98]
                  transition-all duration-200
                  disabled:opacity-40"
              >
                Checkout
              </button>
            )}
          </div>
        )}

        {/* Order confirmation */}
        {orderConfirmed && (
          <div className="border-t border-zinc-800 px-6 py-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-900/30 border border-emerald-700/50 flex items-center justify-center">
              <svg className="w-6 h-6 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div>
              <p className="font-display text-xl uppercase tracking-wider text-zinc-100">Order Placed</p>
              <p className="text-xs text-zinc-500 mt-1">Your records are on their way</p>
            </div>
            <button
              onClick={() => {
                setOrderConfirmed(null);
                toggleCart();
              }}
              className="w-full py-3 font-display text-sm uppercase tracking-[0.25em]
                border border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200
                transition-all duration-200"
            >
              Continue Browsing
            </button>
          </div>
        )}

        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-zinc-950/70 flex items-center justify-center z-10">
            <div className="w-6 h-6 border-2 border-zinc-700 border-t-crimson rounded-full animate-spin" />
          </div>
        )}
      </div>
    </>
  );
}
