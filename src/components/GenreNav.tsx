"use client";

import Link from "next/link";

interface NavCategory {
  name: string;
  path: string;
}

const BASE_PATH = "/entertainment/vinyl/rock";

export function GenreNav({
  categories,
  basePath,
}: {
  categories: NavCategory[];
  basePath: string;
}) {
  return (
    <nav className="flex flex-wrap gap-2">
      {categories.map((cat) => {
        const segments = cat.path.replace(/.*\/rock\//, "").split("/").filter(Boolean);
        const href = "/" + segments.join("/");
        return (
          <Link
            key={cat.path}
            href={href}
            className="group relative px-4 py-2 text-sm font-display uppercase tracking-wider
              text-zinc-400 hover:text-zinc-50
              border border-zinc-800 hover:border-crimson
              bg-transparent hover:bg-crimson/10
              transition-all duration-200"
          >
            <span className="relative z-10">{cat.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
