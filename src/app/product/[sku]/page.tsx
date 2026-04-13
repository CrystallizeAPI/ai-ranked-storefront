import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { getProductBySku } from "@/lib/data";
import { CartButton } from "@/components/CartButton";
import { AddToCartButton } from "@/components/AddToCartButton";
import { Recommendations } from "@/components/Recommendations";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  const { sku } = await params;
  const product = await getProductBySku(sku);

  if (!product) notFound();

  const { name, artist, price, description, image, relevanceScore } = product;

  return (
    <main className="min-h-screen grain">
      {/* Header */}
      <header className="border-b border-zinc-800/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <Link
            href="/"
            className="text-xs tracking-[0.2em] uppercase text-zinc-500 hover:text-crimson transition-colors"
          >
            &larr; Back to records
          </Link>
          <CartButton />
        </div>
      </header>

      {/* Product Detail */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-16">
          {/* Image */}
          <div className="relative aspect-square bg-zinc-900 rounded-lg overflow-hidden">
            {image ? (
              <Image
                src={image.url}
                alt={name}
                width={image.width}
                height={image.height}
                className="object-cover w-full h-full"
                priority
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <div className="relative w-40 h-40 animate-vinyl-spin">
                  <div className="absolute inset-0 rounded-full bg-zinc-800 border-2 border-zinc-700" />
                  <div className="absolute inset-[12px] rounded-full border border-zinc-700/50" />
                  <div className="absolute inset-[24px] rounded-full border border-zinc-700/30" />
                  <div className="absolute inset-[60px] rounded-full bg-zinc-700" />
                  <div className="absolute inset-[72px] rounded-full bg-zinc-900" />
                </div>
              </div>
            )}

            {relevanceScore != null && relevanceScore > 0 && (
              <div className="absolute top-4 right-4 bg-crimson/90 text-white text-xs font-bold px-2 py-1 rounded tracking-wider uppercase">
                {Math.round(relevanceScore * 100)}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex flex-col justify-center">
            {artist && (
              <p className="text-sm text-crimson/80 tracking-[0.15em] uppercase mb-2">
                {artist}
              </p>
            )}

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl uppercase tracking-wide text-zinc-50 leading-none">
              {name}
            </h1>

            {description && (
              <p className="mt-6 text-sm text-zinc-400 leading-relaxed whitespace-pre-line max-h-48 overflow-y-auto">
                {description}
              </p>
            )}

            <div className="mt-8">
              {price > 0 ? (
                <span className="font-display text-4xl text-zinc-100 tracking-wide">
                  ${price.toFixed(2)}
                </span>
              ) : (
                <span className="text-sm text-zinc-600 italic uppercase tracking-wide">
                  Price on request
                </span>
              )}
            </div>

            <div className="mt-6 max-w-xs">
              <AddToCartButton
                sku={sku}
                price={price}
                artist={artist}
                productPath={product.path}
                productName={name}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Recommendations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 border-t border-zinc-800/60">
        <Recommendations excludeSku={sku} />
      </section>
    </main>
  );
}
