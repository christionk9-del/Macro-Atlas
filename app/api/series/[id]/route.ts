import { NextResponse } from "next/server";
import { getSeries } from "@/lib/adapters";
import { cacheFor } from "@/lib/cacheControl";
import { metricById } from "@/lib/metrics";

export const maxDuration = 30; // seconds, longer than the slowest source is given

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const metric = metricById((await ctx.params).id);
  if (!metric) return NextResponse.json({ error: "Unknown measure" }, { status: 404 });
  const series = await getSeries(metric);
  const live = !metric.indicator || series.saved === null;
  return NextResponse.json(series, { headers: cacheFor(86400, live) });
}
