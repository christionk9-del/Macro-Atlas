import { NextResponse } from "next/server";
import { getSeries } from "@/lib/adapters";
import { metricById } from "@/lib/metrics";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const metric = metricById((await ctx.params).id);
  if (!metric) return NextResponse.json({ error: "Unknown measure" }, { status: 404 });
  return NextResponse.json(await getSeries(metric), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
