import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getMarkets } from "@/lib/adapters/markets";
import { checkAll, pushIsOn } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const hash = (s: string) => createHash("sha256").update(s).digest();

/** Run once a day by Vercel (vercel.json), which sends CRON_SECRET. Nobody else can start it. */
export async function GET(req: NextRequest) {
  if (!pushIsOn()) return NextResponse.json({ on: false });
  if (!timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${process.env.CRON_SECRET}`))) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  try {
    const count = await checkAll((await getMarkets()).data);
    console.log("[push] daily check:", JSON.stringify(count));
    return NextResponse.json(count);
  } catch (err) {
    console.error("[push] the daily check failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The check failed." }, { status: 500 });
  }
}
