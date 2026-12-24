import { NextResponse } from "next/server";
import housing from "@/lib/data/housing.json";

export const dynamic = "force-static";
export function GET() {
  return NextResponse.json(housing);
}
