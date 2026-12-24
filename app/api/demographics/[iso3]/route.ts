import { NextResponse } from "next/server";
import { getDemographics } from "@/lib/adapters/demographics";

export async function GET(_req: Request, ctx: { params: Promise<{ iso3: string }> }) {
  const data = await getDemographics((await ctx.params).iso3);
  if (!data) return NextResponse.json({ error: "Unknown country" }, { status: 404 });
  return NextResponse.json(data, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
