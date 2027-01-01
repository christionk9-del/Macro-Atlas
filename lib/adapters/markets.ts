import { unstable_cache } from "next/cache";
import housing from "@/lib/data/housing.json";
import savedPe from "@/lib/data/pe.json";
import PLACES from "@/lib/data/places.json";
import { currencyTrends, peFigures, startTrends, stockTrends, type Market, type StartTrend } from "@/lib/marketSums";
import type { Trend, TrendFile } from "@/lib/trend";
import savedMarket from "@/public/data/markets.json";
import savedStart from "@/public/data/start.json";
import savedTrend from "@/public/data/trend.json";
import { getNews, type News } from "./news";
import type { Series } from "./types";

// Market figures, fetched by the server and kept for some hours. Each source stands alone: if one
// is down, its last saved figures are shown with their own date, and the others stay live.
const saved = savedMarket as unknown as Market;
const HOUR = 3600, DAY_MS = 864e5;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

async function attempt<T>(what: string, job: () => Promise<T>): Promise<T | null> {
  try { return await job(); } catch (err) { console.error(`[markets] ${what} failed:`, err instanceof Error ? err.message : err); return null; }
}
const AGENT = "economy-globe/1.0";
async function get(url: string, cache: RequestInit): Promise<Response> {
  const ask = () => fetch(url, { ...cache, headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(12_000) });
  // One more try when the connection drops. A source that is only slow is not asked again.
  const res = await ask().catch((err) => { if (err?.name === "TimeoutError") throw new Error(`${new URL(url).host} did not answer in time`); return ask(); });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}

// ---------- currencies, gold and silver ----------
/** One day of open exchange rates, from the first of the project's two addresses that answers. A past day never changes. */
async function rates(when: string): Promise<{ date: string; usd: Record<string, number> }> {
  const cache: RequestInit = when === "latest" ? { cache: "no-store" } : { next: { revalidate: 60 * 24 * HOUR } };
  const file = "v1/currencies/usd.min.json";
  const body = await get(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${when}/${file}`, cache)
    .catch(() => get(`https://${when}.currency-api.pages.dev/${file}`, cache)).then((r) => r.json()) as { date?: string; usd?: Record<string, number> };
  if (!body.date || !(body.usd?.eur! > 0) || !(body.usd?.xau! > 0)) throw new Error("The exchange rates came back empty");
  return { date: body.date, usd: body.usd! };
}

const currencies = unstable_cache(async (): Promise<Pick<Market, "asOf" | "dates" | "fx"> & { metals: Pick<Market["com"], "gold" | "silver"> }> => {
  const newest = await rates("latest"), end = +new Date(newest.date);
  if (newest.date < saved.asOf) throw new Error(`Rates are from ${newest.date}, older than the saved ones`);
  // The same weekday back to a year ago, on the saved file's weekday so its dates are reused, then the last ten days.
  const first = +new Date(saved.dates[0]), weekly: string[] = [], daily: string[] = [];
  for (let t = first; t <= end; t += 7 * DAY_MS) if (end - t <= 370 * DAY_MS && end - t > 9 * DAY_MS) weekly.push(iso(t));
  for (let t = end - 9 * DAY_MS; t <= end; t += DAY_MS) daily.push(iso(t));
  const codes = Object.keys(saved.fx), dates: string[] = [], days: { fx: (number | null)[]; gold: number; silver: number }[] = [];
  const at = (id: string) => new Map(saved.com[id]);
  const [gold, silver] = [at("gold"), at("silver")];
  const wanted = [...weekly, ...daily];
  const found = new Map<string, (typeof days)[number]>();
  for (let i = 0; i < wanted.length; i += 8) {
    await Promise.all(wanted.slice(i, i + 8).map(async (d) => {
      const k = saved.dates.indexOf(d);
      if (k >= 0 && gold.has(d) && silver.has(d)) return found.set(d, { fx: codes.map((c) => saved.fx[c][k]), gold: gold.get(d)!, silver: silver.get(d)! });
      // A day the project did not publish is left out.
      const r = d === newest.date ? newest : await rates(d).catch(() => null);
      if (r && r.date === d) found.set(d, { fx: codes.map((c) => { const v = r.usd[c.toLowerCase()]; return v > 0 ? Number(v.toPrecision(6)) : null; }), gold: Number((1 / r.usd.xau).toFixed(2)), silver: Number((1 / r.usd.xag).toFixed(3)) });
    }));
  }
  for (const d of wanted) { const f = found.get(d); if (f) { dates.push(d); days.push(f); } }
  if (dates.length < 50) throw new Error(`Only ${dates.length} days of rates`);
  const fx: Market["fx"] = {};
  // A currency with no rate today is dropped, so the page says so instead of showing an old one.
  codes.forEach((c, i) => { if (days.at(-1)!.fx[i]) fx[c] = days.map((x) => x.fx[i]); });
  const line = (k: "gold" | "silver") => days.map((x, i): [string, number] => [dates[i], x[k]]).filter((p) => p[1] > 0 && Number.isFinite(p[1]));
  return { asOf: newest.date, dates, fx, metals: { gold: line("gold"), silver: line("silver") } };
}, ["market-currencies-1"], { revalidate: 6 * HOUR });

// ---------- oil, gas and the US yield ----------
// Open copies of the US government's files, kept current by the Datasets project. FRED has the same
// figures but does not answer servers like Vercel's.
async function table(file: string): Promise<[string, number][]> {
  const text = await get(`https://raw.githubusercontent.com/datasets/${file}`, { cache: "no-store" }).then((r) => r.text());
  return text.trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && Number(v) > 0).map(([d, v]) => [d, Number(v)]);
}

const ENERGY = { wti: "oil-prices/main/data/wti-daily.csv", brent: "oil-prices/main/data/brent-daily.csv", gas: "natural-gas/main/data/daily.csv" };
const energy = unstable_cache(async () => Object.fromEntries(await Promise.all(Object.entries(ENERGY).map(async ([name, file]) => {
  const all = await table(file), end = +new Date(all.at(-1)?.[0] ?? 0);
  // One year, every fourth trading day, counted back from the newest.
  const year = all.filter(([d]) => end - +new Date(d) <= 368 * DAY_MS).reverse().filter((_, i) => i % 4 === 0).reverse();
  if (year.length < 45 || year.at(-1)![0] < saved.com[name].at(-1)![0]) throw new Error(`${file} is short or older than the saved figures`);
  return [name, year];
}))) as Record<keyof typeof ENERGY, [string, number][]>, ["market-energy-2"], { revalidate: 6 * HOUR });

const usYield = unstable_cache(async () => {
  const s = (await table("bond-yields-us-10y/main/data/monthly.csv")).slice(-60);
  if (s.length < 60 || s.at(-1)![0] < saved.us10y.at(-1)![0]) throw new Error("The US yield file is short or older than the saved figures");
  return s;
}, ["market-yield-2"], { revalidate: 24 * HOUR });

// ---------- whole series, for files ----------
export interface DailyFile { source: string; url: string; fetched: string; rows: [string, number][] }
const today = () => iso(Date.now());
const EIA: Record<keyof typeof ENERGY, string> = { wti: "https://www.eia.gov/dnav/pet/hist/RWTCD.htm", brent: "https://www.eia.gov/dnav/pet/hist/RBRTED.htm", gas: "https://www.eia.gov/dnav/ng/hist/rngwhhdD.htm" };
export const marketFile = unstable_cache(async (id: keyof typeof ENERGY | "us10y"): Promise<DailyFile> => {
  const rows = await table(id === "us10y" ? "bond-yields-us-10y/main/data/monthly.csv" : ENERGY[id]);
  if (rows.length < 60) throw new Error(`${id} is short`);
  return { rows, fetched: today(), ...(id === "us10y" ? { source: "Federal Reserve, by way of the Datasets project", url: "https://www.federalreserve.gov/releases/h15/" }
    : { source: "US Energy Information Administration, by way of the Datasets project", url: EIA[id] }) };
}, ["market-file-1"], { revalidate: 24 * HOUR });
/** Units of a currency for one euro on each business day since 1999, as the European Central Bank published them. */
export const ecbFile = unstable_cache(async (code: string): Promise<DailyFile> => {
  const xml = await get("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml", { cache: "no-store" }).then((r) => r.text());
  const rows: DailyFile["rows"] = [], rate = new RegExp(`currency=["']${code}["'] rate=["']([\\d.]+)["']`);
  for (const day of xml.split("<Cube time=").slice(1)) {
    const value = Number(rate.exec(day)?.[1]);
    if (value > 0) rows.push([day.slice(1, 11), value]);
  }
  if (rows.length < 60 || !/^\d{4}-\d\d-\d\d$/.test(rows[0][0])) throw new Error(`The ECB file has no ${code}`);
  return { rows: rows.reverse(), source: "European Central Bank", fetched: today(), url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html" };
}, ["ecb-file-1"], { revalidate: 12 * HOUR });

// ---------- share prices ----------
const onMap = new Set(PLACES.filter((p) => p.kind === "country").map((p) => p.iso3));
const stocks = unstable_cache(async (): Promise<Record<string, Trend>> => {
  const from = iso(Date.now() - 800 * DAY_MS).slice(0, 7);
  const text = await get(`https://sdmx.oecd.org/public/rest/data/OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/.M.SHARE......?startPeriod=${from}&dimensionAtObservation=AllDimensions&format=csvfile`, { cache: "no-store" }).then((r) => r.text());
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(","));
  const [area, month, value] = ["REF_AREA", "TIME_PERIOD", "OBS_VALUE"].map((c) => head.indexOf(c));
  if (Math.min(area, month, value) < 0) throw new Error("The OECD's file has changed its columns");
  const shares: Record<string, [string, number][]> = {};
  // A zero means the OECD has no figure.
  for (const r of rows) if (onMap.has(r[area]) && Number(r[value]) > 0) (shares[r[area]] ??= []).push([r[month], Number(r[value])]);
  for (const s of Object.values(shares)) s.sort((a, b) => a[0].localeCompare(b[0]));
  const out = stockTrends(shares);
  if (Object.keys(out).length < 20) throw new Error(`Only ${Object.keys(out).length} share indexes`);
  return out;
}, ["market-stocks-2"], { revalidate: 12 * HOUR });

// ---------- what the pages ask for ----------
/** `live` is false when any part had to come from the saved copy. */
export async function getMarkets(): Promise<{ data: Market; live: boolean }> {
  const [fx, oil, bond] = await Promise.all([attempt("exchange rates", currencies), attempt("energy prices", energy), attempt("US yield", usYield)]);
  const { metals = null, ...rest } = fx ?? {};
  return { live: !!(fx && oil && bond), data: { ...saved, ...rest, com: { ...saved.com, ...oil, ...metals }, us10y: bond ?? saved.us10y } };
}

export async function getTrend(): Promise<{ data: TrendFile; live: boolean }> {
  const [market, shares] = await Promise.all([getMarkets(), attempt("share prices", stocks)]);
  return { live: market.live && !!shares, data: {
    saved: iso(Date.now()), from: market.data.dates[0], currencies: currencyTrends(market.data),
    stocks: shares ?? (savedTrend.stocks as Record<string, Trend>),
  } };
}

const nameOf = (id: string) => PLACES.find((p) => p.iso3 === id)?.name ?? id;
export async function getStart(): Promise<{ data: { news: News; trends: StartTrend[] }; live: boolean }> {
  const [{ data, live }, news] = await Promise.all([getMarkets(), getNews()]);
  return { live: live && !!news, data: { news: news ?? savedStart.news, trends: startTrends(data, housing as unknown as Parameters<typeof startTrends>[1], nameOf) } };
}

// ---------- P/E ratios ----------
const PE_FILE = "https://pages.stern.nyu.edu/~adamodar/pc/datasets/countrystats.xls";
const byName = new Map(PLACES.filter((p) => p.kind === "country").map((p) => [p.name, p.iso3]));
/** NYU Stern replaces this file each January. It counts for the year that had just ended. */
const newestPe = unstable_cache(async (): Promise<{ year: number; values: Record<string, number> }> => {
  const { read, utils } = await import("@e965/xlsx");
  const book = read(new Uint8Array(await (await get(PE_FILE, { cache: "no-store" })).arrayBuffer()), { type: "array" });
  const rows = utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: true });
  // Excel counts days from the end of 1899.
  const day = rows[0]?.[1], updated = typeof day === "number" ? new Date(Date.UTC(1899, 11, 30) + day * DAY_MS) : null;
  if (!/date updated/i.test(String(rows[0]?.[0])) || !updated || updated.getUTCMonth() > 2) throw new Error("NYU's file has no January date");
  const top = rows.findIndex((r) => r.some((c) => /trailing pe/i.test(String(c)))), head = (rows[top] ?? []).map(String);
  const [n, pe] = [head.findIndex((c) => /number of firms|^count$/i.test(c)), head.findIndex((c) => /median.*trailing pe/i.test(c))];
  if (n < 0 || pe < 0) throw new Error("NYU's file has changed its columns");
  const values = peFigures(rows.slice(top + 1).map((r) => ({ country: String(r[0] ?? "").trim(), companies: Number(r[n]), pe: Number(r[pe]) })), (name) => byName.get(name));
  if (Object.keys(values).length < 60) throw new Error(`NYU's file gave only ${Object.keys(values).length} countries`);
  return { year: updated.getUTCFullYear() - 1, values };
}, ["market-pe-1"], { revalidate: 24 * HOUR });

export async function getPe(): Promise<Series> {
  const series = savedPe as unknown as Series, found = await attempt("P/E ratios", newestPe);
  if (!found || found.year < 2025) return series;
  const values: Series["values"] = {};
  for (const id of new Set([...Object.keys(series.values), ...Object.keys(found.values)])) {
    const past = (series.values[id] ?? []).filter(([y]) => y !== found.year);
    values[id] = found.values[id] ? [...past, [found.year, found.values[id]]] : past;
  }
  return { ...series, saved: null, values: Object.fromEntries(Object.entries(values).filter(([, v]) => v.length)) };
}
