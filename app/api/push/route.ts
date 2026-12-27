import { NextResponse, type NextRequest } from "next/server";
import { deviceShape, forgetDevice, goneShape, publicKey, pushIsOn, saveDevice, tooMany } from "@/lib/push";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const down = (err: unknown) => { console.error("[push]", err instanceof Error ? err.message : err); return reply({ error: "Phone alerts are not answering right now. Try again later." }, 503); };

/** Whether phone alerts are set up here, and the public key a browser needs to turn them on. */
export async function GET() {
  if (!pushIsOn()) return reply({ on: false });
  try { return reply({ on: true, key: await publicKey() }); } catch (err) { return down(err); }
}

/** The checks both writes share. Gives the request's contents, or the reply that refuses it. */
async function open(req: NextRequest): Promise<{ body: unknown } | { no: NextResponse }> {
  if (!pushIsOn()) return { no: reply({ error: "Phone alerts are not set up." }, 404) };
  const from = req.headers.get("origin");
  if (!from || !URL.canParse(from) || new URL(from).host !== req.headers.get("host")) return { no: reply({ error: "Not allowed." }, 403) };
  if (await tooMany(req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown")) return { no: reply({ error: "Too many changes. Try again in an hour." }, 429) };
  const text = await req.text();
  if (text.length > 8000) return { no: reply({ error: "Too much at once." }, 413) };
  try { return { body: JSON.parse(text) }; } catch { return { no: reply({ error: "Not understood." }, 400) }; }
}

export async function POST(req: NextRequest) {
  try {
    const got = await open(req);
    if ("no" in got) return got.no;
    const device = deviceShape.safeParse(got.body);
    if (!device.success) return reply({ error: "Not understood." }, 400);
    const alerts = await saveDevice(device.data);
    if (alerts === "full") return reply({ error: "Phone alerts are full right now." }, 503);
    if (alerts === "refused") return reply({ error: "Your browser's notification service refused the first notification." }, 502);
    return reply({ alerts });
  } catch (err) { return down(err); }
}

export async function DELETE(req: NextRequest) {
  try {
    const got = await open(req);
    if ("no" in got) return got.no;
    const gone = goneShape.safeParse(got.body);
    if (!gone.success) return reply({ error: "Not understood." }, 400);
    await forgetDevice(gone.data.endpoint);
    return reply({ alerts: [] });
  } catch (err) { return down(err); }
}
