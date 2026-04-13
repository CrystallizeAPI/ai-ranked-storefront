import Link from "next/link";

export function Pagination({
  segments,
  page,
  hasMore,
  hasPrevious,
  totalHits,
}: {
  segments: string[];
  page: number;
  hasMore: boolean;
  hasPrevious: boolean;
  totalHits: number;
}) {
  const basePath = "/" + segments.join("/");

  return (
    <div className="flex items-center justify-between pt-10 border-t border-zinc-800/60 mt-10">
      <p className="text-xs tracking-[0.15em] uppercase text-zinc-600">
        {totalHits} records
      </p>
      <div className="flex gap-3">
        {hasPrevious && (
          <Link
            href={`${basePath}?page=${page - 1}`}
            className="px-5 py-2.5 text-xs font-display uppercase tracking-[0.2em]
              border border-zinc-800 text-zinc-400
              hover:border-zinc-600 hover:text-zinc-200
              transition-all duration-200"
          >
            ← Prev
          </Link>
        )}
        {hasMore && (
          <Link
            href={`${basePath}?page=${page + 1}`}
            className="px-5 py-2.5 text-xs font-display uppercase tracking-[0.2em]
              border border-crimson bg-crimson text-white
              hover:bg-crimson-dark
              transition-all duration-200"
          >
            Next →
          </Link>
        )}
      </div>
    </div>
  );
}
