import type { Kind } from "./countries";
import { metricById, metricsFor } from "./metrics";
import { slugOf } from "./site";
import { readLegs, writeLegs, type Leg } from "./trade";
import { trendLayer } from "./trend";

/** What the address bar remembers about the globe, so a view can be shared or reloaded. */
export interface View { kind: Kind; place?: string; map?: string; rank?: string; compare?: string[]; ask?: string; trade?: Leg[] }

export function readView(search: string): View {
  const q = new URLSearchParams(search);
  const kind: Kind = q.get("area") === "us" || q.has("state") ? "state" : "country";
  const measure = (key: string) => { const id = q.get(key); return id && metricsFor(kind).some((m) => m === metricById(id)) ? id : undefined; };
  return {
    kind, place: q.get("state") ?? q.get("country") ?? undefined,
    map: q.get("map") === "political" ? "political" : trendLayer(q.get("map") ?? "")?.id ?? measure("map"), rank: measure("rank"),
    compare: q.get("compare")?.split(",").slice(0, 4), ask: q.get("ask") ?? undefined,
    trade: q.has("trade") ? readLegs(q.get("trade")!) : undefined,
  };
}

export function writeView(v: { kind: Kind; place: { name: string; kind: Kind } | null; layer: string; rank: string | null; compare: string[]; ask: string | null; /** Null when the trade builder is closed. */ trade: Leg[] | null }): string {
  const q: string[] = [];
  if (v.place) q.push(`${v.place.kind}=${slugOf(v.place.name)}`);
  if (v.kind === "state" && v.place?.kind !== "state") q.push("area=us");
  if (v.layer !== "earth") q.push(`map=${v.layer}`);
  if (v.ask) q.push(`ask=${v.ask}`);
  else if (v.trade) q.push(`trade=${writeLegs(v.trade)}`);
  else if (v.rank) q.push(`rank=${v.rank}`);
  else if (v.compare.length) q.push(`compare=${v.compare.join(",")}`);
  return q.length ? `/?${q.join("&")}` : "/";
}
