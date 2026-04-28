import { NextRequest, NextResponse } from "next/server";
import { getAllRockProducts } from "@/lib/data";

export async function GET(req: NextRequest) {
  const exclude = req.nextUrl.searchParams.get("exclude") ?? "";
  const excludeSet = new Set(
    exclude
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const products = await getAllRockProducts();

  // Send all products so the client can re-rank by taste.
  // Exclude the current product(s).
  const filtered = excludeSet.size
    ? products.filter((p) => !excludeSet.has(p.sku))
    : products;

  return NextResponse.json({ products: filtered });
}
