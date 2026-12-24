import { NextResponse } from "next/server";
import { getHistory } from "@/lib/adapters/history";

export async function GET(_req: Request, ctx: { params: Promise<{ iso3: string }> }) {
  const history = await getHistory((await ctx.params).iso3);
  if (!history) return NextResponse.json({ error: "Unknown country" }, { status: 404 });
  return NextResponse.json(history, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=604800" } });
}
