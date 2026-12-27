import { createHash, createHmac } from "node:crypto";
import * as webpush from "web-push";
import { z } from "zod";
import savedMarket from "@/public/data/markets.json";
import type { Market } from "@/lib/marketSums";
import { SITE } from "@/lib/site";

// Alerts that arrive when the site is closed. For each device that turns them on, a small Redis database
// holds its alerts and the address its browser gave for notifications: no name, email or account.
const DB_URL = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
const SECRET = process.env.CRON_SECRET;
/** Off until the database is connected and CRON_SECRET is set. */
export const pushIsOn = () => !!(DB_URL && DB_TOKEN && SECRET && SECRET.length >= 16);

async function db<T>(...command: (string | number)[]): Promise<T> {
  const res = await fetch(DB_URL!, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${DB_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify(command),
  });
  const body = await res.json().catch(() => null) as { result?: T; error?: string } | null;
  if (!res.ok || !body || body.error) throw new Error(`The database answered ${res.status} to ${command[0]}`);
  return body.result as T;
}

// ---------- what a device may send ----------
export const MAX_ALERTS = 20;
const MAX_DEVICES = 5000;
const market = savedMarket as unknown as Market;
/** Only the browser makers' own notification services, so nobody can point this server at another address. */
const SERVICES = [/^([a-z0-9-]+\.)+push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
const address = z.string().max(1000).refine((s) => {
  try { const u = new URL(s); return u.protocol === "https:" && !u.port && !u.username && SERVICES.some((ok) => ok.test(u.hostname)); } catch { return false; }
});
const b64 = (min: number, max: number) => z.string().min(min).max(max).regex(/^[\w-]+=*$/);
const hitShape = z.object({ value: z.number().positive(), at: z.number().positive(), on: z.string().regex(/^\d{4}-\d\d-\d\d$/).optional() });
const alertShape = z.object({
  id: z.number().int().positive(), kind: z.enum(["fx", "com"]), key: z.string().max(8), dir: z.enum(["above", "below"]), target: z.number().positive(), hit: hitShape.nullable(),
}).refine((a) => Object.hasOwn(a.kind === "fx" ? market.fx : market.com, a.key));
export const deviceShape = z.object({
  subscription: z.object({ endpoint: address, keys: z.object({ p256dh: b64(80, 100), auth: b64(16, 32) }) }),
  alerts: z.array(alertShape).max(MAX_ALERTS),
});
export const goneShape = z.object({ endpoint: address });
type Sent = z.infer<typeof deviceShape>;
export type Alert = Sent["alerts"][number];
interface Device extends Sent { seen: number }

const DEVICES = "push:devices";
const idOf = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

/** True when this visitor has asked too often in the past hour. Only a scrambled form of the address is kept, for that hour. */
export async function tooMany(ip: string): Promise<boolean> {
  const key = `push:rate:${createHmac("sha256", SECRET!).update(ip).digest("hex").slice(0, 32)}`;
  const n = await db<number>("INCR", key);
  if (n === 1) await db("EXPIRE", key, 3600);
  return n > 60;
}

// ---------- sending ----------
interface Keys { publicKey: string; privateKey: string }
let keys: Promise<Keys> | null = null;
/** The pair that proves a notification is from this site. Made once and kept in the database. */
const vapid = () => keys ??= (async () => {
  let text = await db<string | null>("GET", "push:vapid");
  if (!text) {
    await db("SET", "push:vapid", JSON.stringify(webpush.generateVAPIDKeys()), "NX"); // two servers may race; the first wins
    text = await db<string>("GET", "push:vapid");
  }
  return JSON.parse(text) as Keys;
})().catch((err) => { keys = null; throw err; });
export const publicKey = async () => (await vapid()).publicKey;

interface Note { title: string; body: string; tag: string }
/** "gone" means the browser has thrown the address away. */
async function send(to: Sent["subscription"], note: Note): Promise<"sent" | "gone" | "failed"> {
  try {
    await webpush.sendNotification(to, JSON.stringify(note), { vapidDetails: { subject: SITE, ...(await vapid()) }, TTL: 24 * 3600, timeout: 10_000 });
    return "sent";
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) return "gone";
    console.error("[push] a notification was not accepted:", code ?? (err as Error).message);
    return "failed";
  }
}

// ---------- devices ----------
const read = async (id: string) => { const text = await db<string | null>("HGET", DEVICES, id); return text ? JSON.parse(text) as Device : null; };
const write = (id: string, d: Device) => db("HSET", DEVICES, id, JSON.stringify(d));
const same = (a: Alert, b: Alert) => a.id === b.id && a.kind === b.kind && a.key === b.key && a.dir === b.dir && a.target === b.target;

/** Saves a device's list, and gives it back with the alerts already reached. A new device gets a first notification, and is saved only if that is accepted. */
export async function saveDevice({ subscription, alerts }: Sent): Promise<Alert[] | "full" | "refused"> {
  const id = idOf(subscription.endpoint), old = await read(id);
  if (!old) {
    if (await db<number>("HLEN", DEVICES) >= MAX_DEVICES) return "full";
    if (await send(subscription, { title: "Phone alerts are on", body: "Macro Atlas checks your alerts once a day.", tag: "welcome" }) !== "sent") return "refused";
  }
  const merged = alerts.map((a) => ({ ...a, hit: a.hit ?? old?.alerts.find((b) => same(a, b))?.hit ?? null }));
  await write(id, { subscription, alerts: merged, seen: Date.now() });
  return merged;
}
export const forgetDevice = (endpoint: string) => db("HDEL", DEVICES, idOf(endpoint));

// ---------- the daily check ----------
const DAY_MS = 864e5;
const NAMES: Record<string, string> = { wti: "Crude oil (WTI)", brent: "Crude oil (Brent)", gas: "Natural gas (Henry Hub)", gold: "Gold", silver: "Silver" };
const number = (x: number) => x.toLocaleString("en-US", x >= 20 && x < 1000 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: x >= 1000 ? 0 : x >= 0.01 ? 4 : 6 });
const dollars = (x: number) => "$" + x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The newest figure for an alert. Null when there is none, or it is too old to send news about. */
export function priceFor(a: Pick<Alert, "kind" | "key">, m: Market, now: number): { date: string; value: number } | null {
  const [date, value] = a.kind === "fx" ? [m.asOf, m.fx[a.key]?.at(-1)] : m.com[a.key]?.at(-1) ?? [];
  return date && value && now - +new Date(date) < 10 * DAY_MS ? { date, value } : null;
}
export const isReached = (a: Pick<Alert, "dir" | "target">, value: number) => (a.dir === "above" ? value >= a.target : value <= a.target);
export function noteFor(a: Alert, p: { date: string; value: number }): Note {
  const show = a.kind === "fx" ? number : dollars, name = a.kind === "fx" ? `1 USD in ${a.key}` : NAMES[a.key];
  const day = new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const source = a.kind === "fx" || a.key === "gold" || a.key === "silver" ? "open exchange rates" : "US EIA";
  return { title: `${name} is ${a.dir} ${show(a.target)}`, body: `${show(p.value)} on ${day} (${source}).`, tag: `alert-${a.id}` };
}

export async function checkAll(m: Market): Promise<{ devices: number; sent: number; removed: number; failed: number }> {
  const count = { devices: 0, sent: 0, removed: 0, failed: 0 }, now = Date.now();
  const one = async (id: string, text: string) => {
    count.devices++;
    const device = JSON.parse(text) as Device;
    const forget = async () => { await db("HDEL", DEVICES, id); count.removed++; };
    if (now - device.seen > 180 * DAY_MS) return forget();
    const reached = new Map<number, NonNullable<Alert["hit"]>>();
    for (const a of device.alerts) {
      const p = a.hit ? null : priceFor(a, m, now);
      if (!p || !isReached(a, p.value)) continue;
      const result = await send(device.subscription, noteFor(a, p));
      if (result === "gone") return forget();
      // One that failed stays open, so tomorrow's check tries again.
      if (result === "sent") { reached.set(a.id, { value: p.value, at: now, on: p.date }); count.sent++; } else count.failed++;
    }
    if (!reached.size) return;
    // The list may have changed meanwhile, so only the marks are added to the newest one.
    const fresh = await read(id);
    if (fresh) await write(id, { ...fresh, alerts: fresh.alerts.map((a) => (reached.has(a.id) && !a.hit ? { ...a, hit: reached.get(a.id)! } : a)) });
  };
  const seen = new Set<string>(); // a scan may give the same device twice
  let cursor = "0";
  do {
    const [next, flat] = await db<[string | number, string[]]>("HSCAN", DEVICES, cursor, "COUNT", 200);
    const jobs: (() => Promise<void>)[] = [];
    for (let i = 0; i < flat.length; i += 2) if (!seen.has(flat[i])) { seen.add(flat[i]); jobs.push(() => one(flat[i], flat[i + 1])); }
    for (let i = 0; i < jobs.length; i += 25) await Promise.all(jobs.slice(i, i + 25).map((job) => job().catch((err) => { count.failed++; console.error("[push] a device was skipped:", err instanceof Error ? err.message : err); })));
    cursor = String(next);
  } while (cursor !== "0");
  return count;
}
