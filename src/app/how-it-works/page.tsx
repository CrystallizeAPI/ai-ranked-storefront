import Link from "next/link";

export const metadata = {
  title: "How it works — Rock Vinyl",
  description:
    "Three layers of ranking working together: AI relevance, real purchase signals, and your personal taste.",
};

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="border border-zinc-800 bg-zinc-950/40 px-4 py-3">
      <p className="font-display text-3xl text-zinc-100 tracking-wide leading-none">
        {value}
      </p>
      <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mt-1">
        {label}
      </p>
    </div>
  );
}

function Layer({
  num,
  title,
  tagline,
  bullets,
  accent,
}: {
  num: string;
  title: string;
  tagline: string;
  bullets: string[];
  accent: string;
}) {
  return (
    <div className="border border-zinc-800 bg-zinc-950/40 p-5 sm:p-6 flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          className={`font-mono text-[10px] tracking-[0.2em] uppercase ${accent}`}
        >
          {num}
        </span>
        <h3 className="font-display text-xl uppercase tracking-wide text-zinc-100">
          {title}
        </h3>
      </div>
      <p className="text-sm text-zinc-400 leading-relaxed">{tagline}</p>
      <ul className="space-y-1.5 mt-1">
        {bullets.map((b) => (
          <li
            key={b}
            className="text-xs text-zinc-500 leading-relaxed flex gap-2"
          >
            <span className={`shrink-0 ${accent}`}>—</span>
            <span>{b}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function HowItWorksPage() {
  return (
    <main className="min-h-screen grain">
      <header className="border-b border-zinc-800/60">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center justify-between">
          <Link
            href="/"
            className="text-xs tracking-[0.2em] uppercase text-zinc-500 hover:text-crimson transition-colors"
          >
            &larr; Back to records
          </Link>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-500">
            How it works
          </span>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        {/* Hero */}
        <div className="space-y-5">
          <p className="text-xs tracking-[0.3em] uppercase text-crimson">
            Merchandising, learned
          </p>
          <h1 className="font-display text-5xl sm:text-6xl uppercase tracking-wide text-zinc-50 leading-[0.95]">
            Three layers
            <br />
            One ranking.
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-2xl">
            We blend an AI catalog read, real purchase behaviour and a live
            personal taste vector — into a single relevance score for every
            record. No black box. Every number is explainable.
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat value="4.6k" label="Records ranked" />
          <Stat value="0" label="Runtime AI calls" />
          <Stat value="<50ms" label="Re-rank on add" />
          <Stat value="100%" label="Explainable" />
        </div>

        {/* Three layers */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Layer
            num="01 / Offline"
            accent="text-amber-500"
            title="AI relevance"
            tagline="Claude reads the entire catalog once and scores each record from 0–1, with reasoning."
            bullets={[
              "56 category shards, batches of 50",
              "Score + one-line reasoning per SKU",
              "Cached as static JSON — zero runtime cost",
            ]}
          />
          <Layer
            num="02 / Signals"
            accent="text-violet-500"
            title="Behaviour"
            tagline="Real cart and order data from Crystallize feeds the model and a co-purchase graph."
            bullets={[
              "Cart count, conversion, revenue per SKU",
              "Jaccard co-purchase pairs",
              "Refreshed nightly, deterministic",
            ]}
          />
          <Layer
            num="03 / You"
            accent="text-emerald-500"
            title="Live taste vector"
            tagline="Every add to cart updates a sparse vector in your browser. Rankings re-sort instantly."
            bullets={[
              "Artist × 2, genre × 1, co-buys × 0.5",
              "Exponential decay over 6 months",
              "Cosine similarity on the client",
            ]}
          />
        </div>

        {/* The formula */}
        <div className="border border-zinc-800 bg-zinc-950/60 p-6 sm:p-8 space-y-4">
          <p className="text-[10px] tracking-[0.3em] uppercase text-zinc-500">
            The formula
          </p>
          <p className="font-mono text-sm sm:text-base text-zinc-200 leading-relaxed">
            <span className="text-emerald-400">final</span>{" "}
            <span className="text-zinc-600">=</span>{" "}
            <span className="text-amber-400">ai_score</span>{" "}
            <span className="text-zinc-600">+ 0.3 ×</span>{" "}
            <span className="text-violet-400">cosine(taste, product)</span>
          </p>
          <p className="text-xs text-zinc-500 leading-relaxed max-w-2xl">
            One number, three signals. The AI score is the floor — taste only
            ever lifts a record up, never hides one. Hover any product card to
            see the math live.
          </p>
        </div>

        {/* Why it matters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <p className="font-display text-lg uppercase tracking-wide text-zinc-200">
              Fast
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              No model calls on the request path. Static JSON + client vector
              math. SSR fast, edge friendly.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-lg uppercase tracking-wide text-zinc-200">
              Honest
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Every score is decomposable. You can see the artists, genres and
              co-buys driving it.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-lg uppercase tracking-wide text-zinc-200">
              Personal
            </p>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Taste lives in the browser. No login, no tracking pixel, no cold
              start the moment you click.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="border-t border-zinc-800/60 pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-2xl uppercase tracking-wide text-zinc-100">
              See it in motion
            </p>
            <p className="text-xs text-zinc-500">
              Add a record, watch the grid re-rank. Open the taste panel, top
              right.
            </p>
          </div>
          <Link
            href="/"
            className="inline-block px-8 py-3 font-display text-sm uppercase tracking-[0.25em]
              bg-crimson text-white hover:bg-crimson-dark
              transition-all duration-200"
          >
            Browse records
          </Link>
        </div>
      </section>
    </main>
  );
}
