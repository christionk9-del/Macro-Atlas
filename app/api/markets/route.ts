import { NextResponse } from "next/server";
import { getMarkets } from "@/lib/adapters/markets";
import { cacheFor } from "@/lib/cacheControl";

export const dynamic = "force-dynamic"; // the replies are kept by the CDN, and the figures by the server
export const maxDuration = 60; // seconds. The first call after a quiet spell reads many days of rates

export async function GET() {
  const { data, live } = await getMarkets();
  return NextResponse.json(data, { headers: cacheFor(3 * 3600, live) });
}
