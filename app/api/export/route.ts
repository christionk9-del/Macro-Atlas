import PLACES from "@/lib/data/places.json";
import { getSeries } from "@/lib/adapters";
import { ecbFile, marketFile } from "@/lib/adapters/markets";
import type { Series } from "@/lib/adapters/types";
import { ECB_CODES, ECB_NOTICE, EXPORT_METRICS, MARKET_FILES } from "@/lib/exportable";
import { metricsFor, sourceOf, type Format, type Metric } from "@/lib/metrics";
import { isPro } from "@/lib/pro";

export const maxDuration = 60;

// CSV files, for Pro. Every row carries its own source and date, so a row copied elsewhere still says where it came from.
const COLUMNS = ["place", "place_id", "measure", "value", "unit", "observation_date", "source", "source_url", "license", "retrieved", "note"];
type Row = (string | number)[];
const cell = (v: string | number) => (typeof v === "string" && /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : String(v));

const UNITS: Record<Format, string> = { usd: "US dollars", percent: "percent", count: "people", rate: "per 100,000 people", score: "score, 0 to 100", interest: "percent" };
const LICENSES: [RegExp, string][] = [
  [/^CIA trade/, "Public domain (CIA) and CC BY 4.0 (World Bank)"], [/World Bank|Eurostat/, "CC BY 4.0"],
  [/Land Registry/, "Contains HM Land Registry data (c) Crown copyright. Open Government Licence v3.0"],
  [/CIA|Economic Analysis|Census|FBI|BEA/, "US government, public domain"],
];
const NOTES: Record<string, string> = { "government-debt": "Definitions differ by source: all levels of government, central government only, or the CIA's figure", "trade-balance": "Where the source is the CIA and the World Bank, calculated from their figures" };

function rowsFor(place: { iso3: string; name: string }, metric: Metric, series: Series): Row[] {
  const points = series.values[place.iso3] ?? [];
  if (!points.length) return [[place.name, place.iso3, metric.label, "No data", UNITS[metric.format], "", "", "", "", "", ""]];
  const source = sourceOf(series, place.iso3);
  const copied = place.iso3.startsWith("US-") || series.filled?.ids.includes(place.iso3);
  const got = (copied ? series.copied : series.fetched) ?? series.saved ?? "";
  const license = LICENSES.find(([name]) => name.test(source?.name ?? ""))?.[1];
  // A new source must be added to the list above. Until then its rows say so.
  if (!license) console.error("[export] no license listed for:", source?.name ?? metric.id);
  return points.map(([year, value]) => [place.name, place.iso3, metric.label, value, UNITS[metric.format], year, source?.name ?? "", source?.url ?? "", license ?? "Not confirmed, check the source", got, NOTES[metric.id] ?? ""]);
}

async function build(q: URLSearchParams): Promise<{ name: string; rows: Row[] } | null> {
  const measure = q.get("measure"), market = q.get("market"), places = q.get("places");
  if (measure) {
    const kind = q.get("area") === "us" ? "state" : "country";
    const metric = EXPORT_METRICS.find((m) => m.id === measure && metricsFor(kind).includes(m));
    if (!metric) return null;
    const series = await getSeries(metric);
    return { name: `${metric.id}-${kind === "state" ? "us-states" : "countries"}`, rows: PLACES.filter((p) => p.kind === kind).flatMap((p) => rowsFor(p, metric, series)) };
  }
  if (places) {
    const found = [...new Set(places.split(","))].slice(0, 4).flatMap((id) => PLACES.find((p) => p.iso3 === id) ?? []);
    if (!found.length) return null;
    const kinds = new Set(found.map((p) => p.kind));
    const metrics = EXPORT_METRICS.filter((m) => [...kinds].some((k) => metricsFor(k as "state" | "country").includes(m)));
    const all = await Promise.all(metrics.map(getSeries));
    return { name: found.map((p) => p.iso3.toLowerCase()).join("-"), rows: found.flatMap((p) => metrics.flatMap((m, i) => (metricsFor(p.kind as "state" | "country").includes(m) ? rowsFor(p, m, all[i]) : []))) };
  }
  if (market) {
    if (ECB_CODES.includes(market)) {
      const f = await ecbFile(market);
      return { name: `${market.toLowerCase()}-per-euro`, rows: f.rows.map(([day, v]) => ["Euro area", "", `${market} for 1 euro, reference rate`, v, market, day, f.source, f.url, "Free reuse with source named", f.fetched, ECB_NOTICE]) };
    }
    const file = MARKET_FILES.find((m) => m.id === market);
    if (!file) return null;
    const f = await marketFile(file.id);
    return { name: file.id, rows: f.rows.map(([day, v]) => [file.id === "brent" ? "World" : "United States", file.id === "brent" ? "" : "USA", file.label, v, file.unit, file.id === "us10y" ? day.slice(0, 7) : day, f.source, f.url, "US government figures", f.fetched, file.id === "us10y" ? "Monthly average" : "Daily spot price"]) };
  }
  return null;
}

export async function GET(req: Request) {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!isPro(req)) return no(403, "CSV files are part of Pro.");
  let file;
  try { file = await build(new URL(req.url).searchParams); } catch (err) {
    console.error("[export]", err instanceof Error ? err.message : err);
    return no(502, "The source did not answer. Try again in a few minutes.");
  }
  if (!file) return no(404, "No such file.");
  // The mark at the front tells Excel the text is UTF-8.
  const text = `\uFEFF${[COLUMNS, ...file.rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
  return new Response(text, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="macro-atlas-${file.name}.csv"`, "Cache-Control": "private, no-store" } });
}
