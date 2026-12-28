import { NextResponse } from "next/server";
import { codeIsRight, COOKIE, DAYS, fromHere, isPro, newPass } from "@/lib/pro";

const NEVER = { "Cache-Control": "private, no-store" };
export function GET(req: Request) {
  return NextResponse.json({ pro: isPro(req) }, { headers: NEVER });
}

// A slow-down for guessing, on each server. The length of the code is the real protection.
const tries = new Map<string, number[]>();
function tooMany(who: string): boolean {
  const now = Date.now(), recent = (tries.get(who) ?? []).filter((t) => now - t < 6e5);
  if (tries.size > 2000) tries.clear();
  tries.set(who, [...recent, now]);
  return recent.length >= 10;
}

export async function POST(req: Request) {
  const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: NEVER });
  if (!fromHere(req)) return no(403, "Not allowed.");
  if (tooMany(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown")) return no(429, "Too many tries. Wait ten minutes.");
  const body = await req.json().catch(() => null) as { code?: unknown } | null;
  if (typeof body?.code !== "string" || body.code.length > 200 || !codeIsRight(body.code.trim())) return no(403, "That code is not right.");
  const res = NextResponse.json({ pro: true }, { headers: NEVER });
  res.cookies.set(COOKIE, newPass(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400, secure: req.headers.get("x-forwarded-proto") === "https" });
  return res;
}
export function DELETE(req: Request) {
  if (!fromHere(req)) return NextResponse.json({ error: "Not allowed." }, { status: 403, headers: NEVER });
  const res = NextResponse.json({ pro: false }, { headers: NEVER });
  res.cookies.delete(COOKIE);
  return res;
}
