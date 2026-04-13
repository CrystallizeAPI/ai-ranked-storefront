import { fetchVinylDataFromFiles } from "@/lib/data";
import { InfiniteProductGrid } from "@/components/InfiniteProductGrid";
import { GenreNav } from "@/components/GenreNav";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { CartButton } from "@/components/CartButton";

const PAGE_SIZE = 25;

export default async function Home({
  params,
}: {
  params: Promise<{ segments?: string[] }>;
}) {
  const { segments = [] } = await params;

  const { categoryName, categories, products, totalHits, hasMoreHits } =
    await fetchVinylDataFromFiles(segments, PAGE_SIZE, 0);

  return (
    <main className="min-h-screen grain">
      {/* Header */}
      <header className="relative border-b border-zinc-800/60 overflow-hidden">
        {/* Gradient atmosphere */}
        <div className="absolute inset-0 bg-gradient-to-b from-crimson/5 via-transparent to-transparent pointer-events-none" />
        
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-end gap-5 mb-8">
            {/* Vinyl icon */}
            <div className="relative w-14 h-14 flex-shrink-0">
              <div className="absolute inset-0 rounded-full bg-zinc-800 border-2 border-zinc-700" />
              <div className="absolute inset-[22px] rounded-full bg-crimson" />
              <div className="absolute inset-0 rounded-full border border-zinc-600/30" />
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl uppercase tracking-wide text-zinc-50 leading-none">
                {categoryName ?? "Rock Vinyl"}
              </h1>
              <p className="mt-1 text-sm tracking-[0.2em] uppercase text-zinc-500 font-medium">
                AI-ranked collection &mdash; {totalHits} records
              </p>
            </div>

            <div className="flex-shrink-0 pb-2">
              <CartButton />
            </div>
          </div>

          {segments.length > 0 && <Breadcrumbs segments={segments} currentName={categoryName} />}
          {categories.length > 0 && (
            <GenreNav categories={categories} basePath={`/${segments.join("/")}`} />
          )}
        </div>
      </header>

      {/* Product Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {products.length === 0 ? (
          <div className="text-center py-24">
            <div className="w-16 h-16 rounded-full bg-zinc-800 mx-auto mb-4 flex items-center justify-center">
              <svg className="w-8 h-8 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
              </svg>
            </div>
            <p className="text-zinc-500 text-lg font-display uppercase tracking-wide">No records found</p>
          </div>
        ) : (
          <InfiniteProductGrid
            initialProducts={products}
            totalHits={totalHits}
            initialHasMore={hasMoreHits}
            segments={segments}
          />
        )}
      </section>
    </main>
  );
}
