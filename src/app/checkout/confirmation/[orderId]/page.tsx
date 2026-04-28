import Link from "next/link";

export default async function ConfirmationPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const displayId = decodeURIComponent(orderId);

  return (
    <main className="min-h-screen grain flex flex-col">
      <header className="border-b border-zinc-800/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <Link
            href="/"
            className="text-xs tracking-[0.2em] uppercase text-zinc-500 hover:text-crimson transition-colors"
          >
            &larr; Back to records
          </Link>
        </div>
      </header>

      <section className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full text-center space-y-8">
          <div className="w-20 h-20 mx-auto rounded-full bg-emerald-900/30 border border-emerald-700/50 flex items-center justify-center">
            <svg
              className="w-10 h-10 text-emerald-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>

          <div className="space-y-3">
            <p className="text-xs tracking-[0.3em] uppercase text-emerald-500">
              Order confirmed
            </p>
            <h1 className="font-display text-4xl sm:text-5xl uppercase tracking-wide text-zinc-50 leading-none">
              Your records are spinning their way to you
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md mx-auto">
              Thanks for your order. We&rsquo;ve sent a confirmation by email
              with the full details.
            </p>
          </div>

          <div className="border border-zinc-800 bg-zinc-950/40 p-5 inline-block">
            <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1">
              Order reference
            </p>
            <p className="font-mono text-sm text-zinc-200 break-all">
              {displayId}
            </p>
          </div>

          <div className="pt-4">
            <Link
              href="/"
              className="inline-block px-8 py-3 font-display text-sm uppercase tracking-[0.25em]
                bg-crimson text-white hover:bg-crimson-dark
                transition-all duration-200"
            >
              Continue browsing
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
