import { NextResponse } from "next/server";
import { getHistory } from "@/lib/adapters/history";
import { cacheFor } from "@/lib/cacheControl";

export const maxDuration = 30; // seconds, longer than the slowest source is given

export async function GET(_req: Request, ctx: { params: Promise<{ iso3: string }> }) {
  const found = await getHistory((await ctx.params).iso3);
  if (!found) return NextResponse.json({ error: "Unknown country" }, { status: 404 });
  return NextResponse.json(found.history, { headers: cacheFor(604800, found.live) });
}
