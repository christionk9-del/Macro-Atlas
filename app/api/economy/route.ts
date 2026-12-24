import { NextResponse } from "next/server";
import facts from "@/lib/data/economy.json";

export const dynamic = "force-static";
export function GET() {
  return NextResponse.json(facts);
}
