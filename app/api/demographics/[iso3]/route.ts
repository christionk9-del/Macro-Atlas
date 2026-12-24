import { NextResponse } from "next/server";
import { getDemographics } from "@/lib/adapters/demographics";
import { cacheFor } from "@/lib/cacheControl";

export const maxDuration = 30; // seconds, longer than the slowest source is given

export async function GET(_req: Request, ctx: { params: Promise<{ iso3: string }> }) {
  const found = await getDemographics((await ctx.params).iso3);
  if (!found) return NextResponse.json({ error: "Unknown country" }, { status: 404 });
  return NextResponse.json(found.data, { headers: cacheFor(86400, found.live) });
}
