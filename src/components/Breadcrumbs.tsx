import Link from "next/link";

function prettifySlug(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function Breadcrumbs({
  segments,
  currentName,
}: {
  segments: string[];
  currentName: string | null;
}) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex items-center gap-2 text-xs tracking-[0.15em] uppercase">
        <li>
          <Link href="/" className="text-zinc-500 hover:text-crimson transition-colors duration-200">
            Rock Vinyl
          </Link>
        </li>
        {segments.map((seg, i) => {
          const isLast = i === segments.length - 1;
          const href = "/" + segments.slice(0, i + 1).join("/");
          const name = isLast && currentName ? currentName : prettifySlug(seg);

          return (
            <li key={href} className="flex items-center gap-2">
              <span className="text-zinc-700">/</span>
              {isLast ? (
                <span className="text-zinc-200 font-medium">{name}</span>
              ) : (
                <Link
                  href={href}
                  className="text-zinc-500 hover:text-crimson transition-colors duration-200"
                >
                  {name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
