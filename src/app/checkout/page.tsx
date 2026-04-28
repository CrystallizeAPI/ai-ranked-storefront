"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/components/CartProvider";
import { CartButton } from "@/components/CartButton";
import { Recommendations } from "@/components/Recommendations";

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, isLoading, checkout } = useCart();

  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const cartSkus = useMemo(
    () => cart?.items.map((i) => i.variant?.sku).filter(Boolean) as string[] ?? [],
    [cart]
  );

  // If cart is empty, bounce back home (e.g., after refresh).
  // Skip once we've started placing an order — `checkout()` clears the
  // cart synchronously and we don't want to race the navigation.
  useEffect(() => {
    if (submitting) return;
    if (!cart || cart.items.length === 0) {
      const t = setTimeout(() => router.replace("/"), 50);
      return () => clearTimeout(t);
    }
  }, [cart, router, submitting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await checkout(email, firstName, lastName);
      if (result.success && result.orderId) {
        router.push(`/checkout/confirmation/${encodeURIComponent(result.orderId)}`);
      } else {
        router.push("/checkout/confirmation/confirmed");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setSubmitting(false);
    }
  };

  if (submitting) {
    return (
      <main className="min-h-screen grain flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-zinc-700 border-t-crimson rounded-full animate-spin" />
          <p className="text-xs tracking-[0.2em] uppercase text-zinc-500">
            Placing your order…
          </p>
        </div>
      </main>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <main className="min-h-screen grain flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="font-display text-2xl uppercase tracking-wider text-zinc-500">
            Your cart is empty
          </p>
          <Link
            href="/"
            className="inline-block text-xs tracking-[0.2em] uppercase text-crimson hover:text-crimson-dark"
          >
            Browse records
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen grain">
      {/* Header */}
      <header className="border-b border-zinc-800/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <Link
            href="/"
            className="text-xs tracking-[0.2em] uppercase text-zinc-500 hover:text-crimson transition-colors"
          >
            &larr; Continue shopping
          </Link>
          <h1 className="font-display text-2xl uppercase tracking-wider text-zinc-100 hidden sm:block">
            Checkout
          </h1>
          <CartButton />
        </div>
      </header>

      {/* Split view */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10 lg:gap-12">
          {/* Left: Recommendations */}
          <div className="lg:col-span-3 order-2 lg:order-1">
            <Recommendations
              excludeSkus={cartSkus}
              count={6}
              layout="list"
              heading="Picked for your crate"
            />
            <p className="mt-4 text-xs text-zinc-600 leading-relaxed">
              Add a few more before you check out — they ship together.
            </p>
          </div>

          {/* Right: Checkout form */}
          <div className="lg:col-span-2 order-1 lg:order-2">
            <div className="lg:sticky lg:top-6 space-y-6">
              {/* Order summary */}
              <div className="border border-zinc-800 bg-zinc-950/40 p-5">
                <h2 className="font-display text-lg uppercase tracking-wider text-zinc-200 mb-4">
                  Order summary
                </h2>
                <ul className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {cart.items.map((item) => {
                    const sku = item.variant?.sku;
                    const imageUrl =
                      item.variant?.images?.[0]?.variants?.[0]?.url ??
                      item.variant?.images?.[0]?.url;
                    return (
                      <li key={sku} className="flex gap-3 text-xs">
                        <div className="w-12 h-12 bg-zinc-900 flex-shrink-0 overflow-hidden border border-zinc-800">
                          {imageUrl ? (
                            <img src={imageUrl} alt={item.name} className="w-full h-full object-cover" />
                          ) : null}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-zinc-200 truncate font-medium">{item.name}</p>
                          <p className="text-zinc-500 mt-0.5">Qty {item.quantity}</p>
                        </div>
                        <p className="text-zinc-300 tabular-nums">
                          ${(item.price.gross * item.quantity).toFixed(2)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
                <div className="border-t border-zinc-800 mt-4 pt-4 flex items-baseline justify-between">
                  <span className="font-display uppercase tracking-wider text-zinc-400 text-sm">
                    Total
                  </span>
                  <span className="font-display text-2xl text-zinc-100 tracking-wide">
                    ${cart.total.gross.toFixed(2)}
                    {cart.total.currency && (
                      <span className="text-xs text-zinc-600 ml-1 tracking-wider">
                        {cart.total.currency}
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* Form */}
              <form
                onSubmit={handleSubmit}
                className="border border-zinc-800 bg-zinc-950/40 p-5 space-y-4"
              >
                <h2 className="font-display text-lg uppercase tracking-wider text-zinc-200">
                  Your details
                </h2>

                <div>
                  <label
                    htmlFor="email"
                    className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2
                      placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="firstName"
                      className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1"
                    >
                      First name
                    </label>
                    <input
                      id="firstName"
                      name="given-name"
                      type="text"
                      autoComplete="given-name"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="John"
                      className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2
                        placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lastName"
                      className="block text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1"
                    >
                      Last name
                    </label>
                    <input
                      id="lastName"
                      name="family-name"
                      type="text"
                      autoComplete="family-name"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm px-3 py-2
                        placeholder:text-zinc-700 focus:outline-none focus:border-crimson/60 transition-colors"
                    />
                  </div>
                </div>

                {error && <p className="text-xs text-red-400">{error}</p>}

                <button
                  type="submit"
                  disabled={isLoading || submitting}
                  className="w-full py-3 font-display text-sm uppercase tracking-[0.25em]
                    bg-crimson text-white hover:bg-crimson-dark
                    active:scale-[0.98]
                    transition-all duration-200
                    disabled:opacity-40"
                >
                  {submitting || isLoading ? "Placing order..." : "Place order"}
                </button>

                <p className="text-[10px] text-zinc-600 text-center tracking-wider">
                  Demo checkout — no payment will be taken.
                </p>
              </form>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
