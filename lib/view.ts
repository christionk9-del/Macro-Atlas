import type { Kind } from "./countries";
import { FIRST_YEAR, LAST_YEAR, metricById, metricsFor, PRICES, type PaletteName, type Price } from "./metrics";
import { slugOf } from "./site";
import { readLegs, writeLegs, type Leg } from "./trade";
import { trendLayer } from "./trend";

/** Degrees, and meters above the ground. */
export interface Camera { lon: number; lat: number; height: number; heading: number; pitch: number }
/** Two places from two start years, as ids. */
export interface EraIds { measure: string; span: number; sides: [[string, number], [string, number]] }

/** What Compare starts with. Addresses leave it out, so a view without a measure means this one. */
export const DEFAULT_BY = "gdp-per-capita";

/** What an address remembers about the globe, so a view can be shared, saved or reloaded. */
export interface View {
  kind: Kind; place?: string; map?: string; rank?: string; compare?: string[]; ask?: string; trade?: Leg[];
  year?: number; look?: "day" | "3d"; colors?: PaletteName; price?: Price; by?: string; eras?: EraIds;
  /** Only in links made on purpose. The address bar leaves it out, because it changes all the time. */
  at?: Camera;
}

const whole = (s: string | null, lo: number, hi: number) => { const v = Number(s); return s && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined; };
function readCamera(s: string | null): Camera | undefined {
  const v = s?.split(",").map(Number) ?? [];
  if (v.length !== 5 || !v.every(Number.isFinite)) return;
  const [lon, lat, height, heading, pitch] = v;
  return Math.abs(lon) <= 180 && Math.abs(lat) <= 90 && height >= 100 && height <= 4.5e7 && Math.abs(heading) <= 360 && Math.abs(pitch) <= 90 ? { lon, lat, height, heading, pitch } : undefined;
}
const writeCamera = (c: Camera) => [c.lon.toFixed(4), c.lat.toFixed(4), Math.round(c.height), +c.heading.toFixed(1) % 360, c.pitch.toFixed(1)].map(Number).join(",");
function readEras(s: string | null): EraIds | undefined {
  const m = /^([a-z-]+)\.(\d+)\.([A-Z-]+)\.(\d{4})\.([A-Z-]+)\.(\d{4})$/.exec(s ?? "");
  if (!m || !(m[1] === "house-real" || m[1] === "house-nominal" || metricById(m[1])) || +m[2] < 5 || +m[2] > 60) return;
  return { measure: m[1], span: +m[2], sides: [[m[3], +m[4]], [m[5], +m[6]]] };
}

export function readView(search: string): View {
  const q = new URLSearchParams(search);
  const kind: Kind = q.get("area") === "us" || q.has("state") ? "state" : "country";
  const measure = (key: string) => { const id = q.get(key); return id && metricsFor(kind).some((m) => m === metricById(id)) ? id : undefined; };
  const look = q.get("look"), price = q.get("price");
  return {
    kind, place: q.get("state") ?? q.get("country") ?? undefined,
    map: q.get("map") === "political" ? "political" : trendLayer(q.get("map") ?? "")?.id ?? measure("map"), rank: measure("rank"),
    compare: q.get("compare")?.split(",").slice(0, 4), ask: q.get("ask") ?? undefined,
    trade: q.has("trade") ? readLegs(q.get("trade")!) : undefined,
    year: whole(q.get("year"), FIRST_YEAR, LAST_YEAR), look: look === "day" || look === "3d" ? look : undefined,
    colors: q.get("colors") === "colorblind" ? "colorblind" : undefined, price: PRICES.find((p) => p === price),
    by: metricById(q.get("by") ?? "")?.id, eras: readEras(q.get("eras")), at: readCamera(q.get("at")),
  };
}

export interface Shown {
  kind: Kind; place: { name: string; kind: Kind } | null; layer: string; rank: string | null; compare: string[]; ask: string | null; /** Null when the trade builder is closed. */ trade: Leg[] | null;
  year: number; look: "night" | "day" | "3d"; colors: PaletteName; price: Price | null; by: string; eras: EraIds | null; at?: Camera | null;
}
export function writeView(v: Shown): string {
  const q: string[] = [];
  if (v.place) q.push(`${v.place.kind}=${slugOf(v.place.name)}`);
  if (v.kind === "state" && v.place?.kind !== "state") q.push("area=us");
  if (v.layer !== "earth") q.push(`map=${v.layer}`);
  if (v.layer === "pe" && v.price) q.push(`price=${v.price}`);
  if (v.ask) q.push(`ask=${v.ask}`);
  else if (v.trade) q.push(`trade=${writeLegs(v.trade)}`);
  else if (v.rank) q.push(`rank=${v.rank}`);
  else if (v.eras) q.push(`eras=${[v.eras.measure, v.eras.span, ...v.eras.sides.flat()].join(".")}`);
  else if (v.compare.length) { q.push(`compare=${v.compare.join(",")}`); if (v.by !== DEFAULT_BY) q.push(`by=${v.by}`); }
  if (v.year !== LAST_YEAR) q.push(`year=${v.year}`);
  if (v.look !== "night") q.push(`look=${v.look}`);
  if (v.colors !== "classic") q.push(`colors=${v.colors}`);
  if (v.at) q.push(`at=${writeCamera(v.at)}`);
  return q.length ? `/?${q.join("&")}` : "/";
}
