import { NextResponse } from "next/server";
import { getCoPurchaseMap } from "@/lib/data";

export async function GET() {
  const coPurchase = await getCoPurchaseMap();
  return NextResponse.json(coPurchase);
}
