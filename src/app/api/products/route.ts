import { NextRequest, NextResponse } from "next/server";
import { fetchVinylDataFromFiles } from "@/lib/data";

const PAGE_SIZE = 25;

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const segments = (searchParams.get("segments") ?? "")
    .split("/")
    .filter(Boolean);
  const skip = Math.max(0, parseInt(searchParams.get("skip") ?? "0", 10));

  const { products, totalHits, hasMoreHits } = await fetchVinylDataFromFiles(
    segments,
    PAGE_SIZE,
    skip
  );

  return NextResponse.json({ products, totalHits, hasMore: hasMoreHits });
}
