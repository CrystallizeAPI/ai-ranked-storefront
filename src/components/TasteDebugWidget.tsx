"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getTasteProfile,
  clearTasteProfile,
  decayWeight,
  TASTE_EVENT,
  type TasteProfile,
} from "@/lib/taste";

const CART_ID_KEY = "vinyl-cart-id";

export function TasteDebugWidget() {
  const [open, setOpen] = useState(false);
  const [taste, setTaste] = useState<TasteProfile>({ artists: {}, genres: {} });

  useEffect(() => {
    setTaste(getTasteProfile());
    const onUpdate = () => setTaste(getTasteProfile());
    window.addEventListener(TASTE_EVENT, onUpdate);
    return () => window.removeEventListener(TASTE_EVENT, onUpdate);
  }, []);

  const artists = Object.entries(taste.artists).sort((a, b) => b[1] - a[1]);
  const genres = Object.entries(taste.genres).sort((a, b) => b[1] - a[1]);
  const items = (taste.items ?? []).slice().reverse();
  const totalSignals = artists.reduce((s, [, v]) => s + v, 0) + genres.reduce((s, [, v]) => s + v, 0);
  const isEmpty = artists.length === 0 && genres.length === 0;

  const handleClear = () => {
    clearTasteProfile();
    setTaste({ artists: {}, genres: {} });
  };

  return (
    <div className="fixed top-6 right-[88px] sm:right-24 lg:right-28 z-50 flex flex-col items-end">
      {/* Toggle button */}
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-200 cursor-pointer
          ${open
            ? "bg-zinc-900 border-zinc-700 shadow-lg"
            : "bg-zinc-950/90 border-zinc-800/60 hover:border-zinc-700 hover:bg-zinc-900/80 shadow-md"
          }`}
      >
        <div className={`w-2 h-2 rounded-full transition-colors ${isEmpty ? "bg-zinc-700" : "bg-emerald-500 animate-pulse"}`} />
        <span className="text-[10px] font-mono uppercase tracking-[0.15em] text-zinc-400">
          Taste {isEmpty ? "\u2014" : `(${totalSignals})`}
        </span>
        <svg
          className={`w-3 h-3 text-zinc-600 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Expanded panel */}
      {open && (
        <div className="mt-2 w-72 max-h-[70vh] bg-zinc-950/95 backdrop-blur-md border border-zinc-800 rounded-lg shadow-2xl overflow-hidden animate-fade-in-up flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-zinc-800/80">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-500">
                Taste Profile
              </span>
            </div>
            <Link
              href="/how-it-works"
              onClick={() => setOpen(false)}
              className="text-[9px] font-mono uppercase tracking-[0.15em] text-zinc-500 hover:text-emerald-400 transition-colors flex items-center gap-1"
            >
              How it works
              <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {isEmpty ? (
              <p className="text-[10px] text-zinc-600 italic text-center py-4">
                No taste data yet. Add items to cart to build your profile.
              </p>
            ) : (
              <>
                {/* Artists */}
                {artists.length > 0 && (
                  <div>
                    <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1.5">
                      Artists ({artists.length})
                    </div>
                    <div className="space-y-1">
                      {artists.map(([name, count]) => (
                        <div key={name} className="flex items-center gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-zinc-300 truncate">{name}</span>
                              <span className="text-[9px] font-mono text-zinc-600 shrink-0">×{count}</span>
                            </div>
                            <div className="mt-0.5 h-[3px] bg-zinc-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-crimson rounded-full transition-all duration-300"
                                style={{ width: `${Math.min(100, (count / Math.max(...artists.map(([, c]) => c))) * 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Genres */}
                {genres.length > 0 && (
                  <div>
                    <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1.5">
                      Genres ({genres.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {genres.map(([name, count]) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/50"
                        >
                          <span className="text-[9px] text-zinc-300">{name}</span>
                          <span className="text-[8px] font-mono text-zinc-600">×{count}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Items added */}
                {items.length > 0 && (
                  <div>
                    <div className="text-[8px] text-zinc-600 uppercase tracking-[0.15em] mb-1.5">
                      Items Added ({items.length})
                    </div>
                    <div className="space-y-1">
                      {items.map((item, i) => {
                        const dw = decayWeight(item.addedAt);
                        return (
                        <div key={`${item.sku}-${i}`} className="flex items-center gap-2 py-0.5">
                          <div className="w-1 h-1 rounded-full bg-crimson/60 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="text-[10px] text-zinc-300 truncate block">
                              {item.name || "Unknown"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[8px] font-mono text-zinc-600">{item.sku}</span>
                              {item.genre && (
                                <span className="text-[8px] text-zinc-700">· {item.genre}</span>
                              )}
                              <span className={`text-[8px] font-mono ${dw > 0.6 ? "text-emerald-600" : dw > 0.2 ? "text-amber-600" : "text-red-700"}`}>
                                {(dw * 100).toFixed(0)}%
                              </span>
                            </div>
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Vector dimensions summary */}
                <div className="pt-2 border-t border-zinc-800/60">
                  <div className="text-[8px] font-mono text-zinc-600 leading-relaxed">
                    <span className="text-zinc-500">dimensions:</span>{" "}
                    {artists.length + genres.length}{" "}
                    <span className="text-zinc-700">|</span>{" "}
                    <span className="text-zinc-500">artist_w:</span> 2×{" "}
                    <span className="text-zinc-700">|</span>{" "}
                    <span className="text-zinc-500">genre_w:</span> 1×{" "}
                    <span className="text-zinc-700">|</span>{" "}
                    <span className="text-zinc-500">boost:</span> 0.3
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          {!isEmpty && (
            <div className="px-3 py-2 border-t border-zinc-800/80">
              <button
                onClick={handleClear}
                className="w-full px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.15em] text-crimson/80 hover:text-crimson bg-crimson/5 hover:bg-crimson/10 border border-crimson/20 hover:border-crimson/40 rounded transition-all duration-200 cursor-pointer"
              >
                Clear Taste Profile
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
