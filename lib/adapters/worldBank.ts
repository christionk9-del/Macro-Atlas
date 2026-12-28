import { unstable_cache } from "next/cache";
import type { EconomicsAdapter, Series } from "./types";

const BASE = process.env.WORLD_BANK_BASE_URL ?? "https://api.worldbank.org/v2";
const DAY = 60 * 60 * 24;

interface Row { countryiso3code: string; date: string; value: number | null }

async function rows(indicator: string, query: string, cache: RequestInit = { next: { revalidate: DAY } }): Promise<Row[]> {
  const res = await fetch(`${BASE}/country/all/indicator/${indicator}?format=json&${query}`, {
    ...cache, signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`World Bank answered ${res.status}`);
  const body: unknown = await res.json();
  // Errors arrive as HTTP 200 with a one-element array.
  if (!Array.isArray(body) || !Array.isArray(body[1])) throw new Error("World Bank returned no data");
  return (body[1] as Row[]).filter((r) => r.countryiso3code && typeof r.value === "number" && Number.isInteger(Number(r.date)));
}

/** The most recent figure for each country. */
export async function latest(indicator: string): Promise<Record<string, { value: number; year: number }>> {
  const out: Record<string, { value: number; year: number }> = {};
  for (const r of await rows(indicator, "mrnev=1&per_page=400")) out[r.countryiso3code] = { value: r.value!, year: Number(r.date) };
  return out;
}

/** Every year for every country. The raw reply is over the 2 MB Next.js will cache, so the trimmed one is cached. */
const history = unstable_cache(async (indicator: string): Promise<{ values: Series["values"]; on: string }> => {
  const values: Series["values"] = {};
  for (const r of await rows(indicator, `date=1960:${new Date().getFullYear()}&per_page=20000`, { cache: "no-store" })) {
    (values[r.countryiso3code] ??= []).push([Number(r.date), r.value!]);
  }
  for (const s of Object.values(values)) s.sort((a, b) => a[0] - b[0]);
  return { values, on: new Date().toISOString().slice(0, 10) };
}, ["world-bank-history-2"], { revalidate: DAY });

export const worldBank: EconomicsAdapter = {
  name: "World Bank",
  isEnabled: () => true,
  async getSeries({ id, indicator, about }): Promise<Series> {
    const { values, on } = await history(indicator);
    return { metricId: id, saved: null, fetched: on, country: { name: "World Bank", url: about ?? `https://data.worldbank.org/indicator/${indicator}` }, values };
  },
};
