import { NextRequest, NextResponse } from "next/server";
import { getAllRockProducts } from "@/lib/data";

export async function GET(req: NextRequest) {
  const exclude = req.nextUrl.searchParams.get("exclude") ?? "";
  const products = await getAllRockProducts();

  // Send all products so the client can re-rank by taste.
  // Exclude the current product.
  const filtered = exclude
    ? products.filter((p) => p.sku !== exclude)
    : products;

  return NextResponse.json({ products: filtered });
}
