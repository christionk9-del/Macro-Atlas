import { unstable_cache } from "next/cache";
import housing from "@/lib/data/housing.json";
import savedPe from "@/lib/data/pe.json";
import PLACES from "@/lib/data/places.json";
import { currencyTrends, peFigures, startTrends, stockTrends, type Market, type StartTrend } from "@/lib/marketSums";
import type { Trend, TrendFile } from "@/lib/trend";
import savedMarket from "@/public/data/markets.json";
import savedStart from "@/public/data/start.json";
import savedTrend from "@/public/data/trend.json";
import type { Series } from "./types";

// Market figures, fetched by the server and kept for some hours. Each source stands alone: if one
// is down, its last saved figures are shown with their own date, and the others stay live.
const saved = savedMarket as unknown as Market;
const HOUR = 3600, DAY_MS = 864e5;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

async function attempt<T>(what: string, job: () => Promise<T>): Promise<T | null> {
  try { return await job(); } catch (err) { console.error(`[markets] ${what} failed:`, err instanceof Error ? err.message : err); return null; }
}
// FRED drops requests that do not name their app.
const AGENT = "economy-globe/1.0";
async function get(url: string, cache: RequestInit): Promise<Response> {
  const res = await fetch(url, { ...cache, headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(12_000) });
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

// ---------- FRED, the St. Louis Fed's published files ----------
/** Several series from one file. A blank, a dot or a zero means FRED has no figure. */
async function fred(ids: string[], from: string): Promise<Record<string, [string, number][]>> {
  const out: Record<string, [string, number][]> = {};
  for (let i = 0; i < ids.length; i += 12) { // the most it puts in one file
    const part = ids.slice(i, i + 12);
    const text = await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${part.join()}&cosd=${part.map(() => from).join()}`, { cache: "no-store" }).then((r) => r.text());
    const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(","));
    if (head[0] !== "observation_date") throw new Error("FRED sent something other than a data file");
    head.slice(1).forEach((id, k) => { out[id] = rows.flatMap((r): [string, number][] => (Number(r[k + 1]) > 0 && r[0] >= from ? [[r[0], Number(r[k + 1])]] : [])); });
  }
  return out;
}

const ENERGY = { wti: "DCOILWTICO", brent: "DCOILBRENTEU", gas: "DHHNGSP" };
const energy = unstable_cache(async () => {
  const s = await fred(Object.values(ENERGY), iso(Date.now() - 385 * DAY_MS));
  return Object.fromEntries(Object.entries(ENERGY).map(([name, id]) => {
    const all = s[id] ?? [], end = +new Date(all.at(-1)?.[0] ?? 0);
    // One year, every fourth trading day, counted back from the newest.
    const year = all.filter(([d]) => end - +new Date(d) <= 368 * DAY_MS).reverse().filter((_, i) => i % 4 === 0).reverse();
    if (year.length < 45 || year.at(-1)![0] < saved.com[name].at(-1)![0]) throw new Error(`FRED's ${id} is short or older than the saved figures`);
    return [name, year];
  })) as Record<keyof typeof ENERGY, [string, number][]>;
}, ["market-energy-1"], { revalidate: 6 * HOUR });

const usYield = unstable_cache(async () => {
  const s = (await fred(["GS10"], iso(Date.now() - 5.2 * 365 * DAY_MS))).GS10?.slice(-60) ?? [];
  if (s.length < 60 || s.at(-1)![0] < saved.us10y.at(-1)![0]) throw new Error("FRED's GS10 is short or older than the saved figures");
  return s;
}, ["market-yield-1"], { revalidate: 24 * HOUR });

const SHARES = "AT AU BE BR CA CH CL CN CZ DE DK ES FI FR GB GR HU ID IE IL IN IT JP KR MX NL NO NZ PL PT RU SE TR US ZA".split(" ");
// Two small Australian territories share its two letters.
const idOf = new Map(PLACES.filter((p) => p.kind === "country" && p.iso2 && p.iso3 !== "ATC" && p.iso3 !== "IOA").map((p) => [p.iso2!.toUpperCase(), p.iso3]));
const stocks = unstable_cache(async (): Promise<Record<string, Trend>> => {
  const s = await fred(SHARES.map((c) => `SPASTT01${c}M661N`), iso(Date.now() - 800 * DAY_MS));
  const found = stockTrends(Object.fromEntries(SHARES.map((c) => [c, (s[`SPASTT01${c}M661N`] ?? []).map(([d, v]): [string, number] => [d.slice(0, 7), v])])));
  const out = Object.fromEntries(Object.entries(found).flatMap(([c, t]) => (idOf.has(c) ? [[idOf.get(c)!, t]] : [])));
  if (Object.keys(out).length < 20) throw new Error(`Only ${Object.keys(out).length} share indexes`);
  return out;
}, ["market-stocks-1"], { revalidate: 12 * HOUR });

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
export async function getStart(): Promise<{ data: { news: typeof savedStart.news; trends: StartTrend[] }; live: boolean }> {
  const { data, live } = await getMarkets();
  return { live, data: { news: savedStart.news, trends: startTrends(data, housing as unknown as Parameters<typeof startTrends>[1], nameOf) } };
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
