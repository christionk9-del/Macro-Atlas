// Government debt as a share of GDP, put together from the World Bank's two debt series and the CIA's.
// Used by the server and by the script that writes the saved copy. Imports types only: Node runs this file as it is.
import type { Series, SourceLink } from "./adapters/types";

type Rows = [number, number][];
type Table = Record<string, Rows>;
const API = "https://api.worldbank.org/v2";
export const ALL_LEVELS: SourceLink = { name: "World Bank, all levels of government", url: "https://databank.worldbank.org/source/quarterly-public-sector-debt" };
export const CENTRAL: SourceLink = { name: "World Bank, central government only", url: "https://data.worldbank.org/indicator/GC.DOD.TOTL.GD.ZS" };
export const CIA: SourceLink = { name: "CIA World Factbook", url: "https://github.com/factbook/factbook.json" };

async function ask(path: string): Promise<unknown> {
  const res = await fetch(`${API}/${path}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`World Bank answered ${res.status}`);
  return res.json();
}
const add = (t: Table, id: string, year: number, v: unknown) => { if (id && Number.isInteger(year) && typeof v === "number") (t[id] ??= []).push([year, v]); };
const inOrder = (t: Table) => { for (const r of Object.values(t)) r.sort((a, b) => a[0] - b[0]); return t; };

/** Debt at the end of each year, from the World Bank and IMF's quarterly debt figures. */
export async function allLevels(): Promise<Table> {
  const ends = Array.from({ length: new Date().getFullYear() - 1994 }, (_, i) => `YR${1995 + i}Q4`).join(";"), out: Table = {};
  const body = await ask(`sources/20/country/all/series/DP.DOD.DECT.CR.GG.Z1/time/${ends}?format=json&per_page=20000`) as { source?: { data?: { variable: { concept: string; id: string }[]; value: unknown }[] } };
  if (!body.source?.data?.length) throw new Error("World Bank returned no debt figures");
  for (const { variable, value } of body.source.data) {
    const of = (c: string) => variable.find((v) => v.concept === c)?.id ?? "";
    add(out, of("Country"), Number(of("Time").slice(2, 6)), value);
  }
  return inOrder(out);
}
export async function central(): Promise<Table> {
  const body = await ask(`country/all/indicator/GC.DOD.TOTL.GD.ZS?format=json&date=1960:${new Date().getFullYear()}&per_page=20000`) as [unknown, { countryiso3code: string; date: string; value: unknown }[]?];
  const out: Table = {};
  if (!Array.isArray(body) || !Array.isArray(body[1])) throw new Error("World Bank returned no debt figures");
  for (const r of body[1]) add(out, r.countryiso3code, Number(r.date), r.value);
  return inOrder(out);
}

/**
 * Leaves out entries that can't be right. The published files hold a few: zeros for every year, a fall from
 * 51% to 0.05%, a figure over a million percent. They are dropped, never corrected.
 */
function sound(t: Table): Table {
  const out: Table = {};
  for (const [id, rows] of Object.entries(t)) {
    const good = rows.filter(([, v]) => v > 0 && v < 500), middle = good.map((r) => r[1]).sort((a, b) => a - b)[Math.floor(good.length / 2)];
    const kept = good.filter(([, v]) => v >= middle / 8);
    if (kept.length) out[id] = kept;
  }
  return out;
}

/** One source for each place, so a line never jumps from one definition to another. */
export function joinDebt(all: Table, middle: Table, cia: Table, ids: string[], saved: string | null, on?: string): Series {
  const [a, b] = [sound(all), sound(middle)];
  // The CIA repeats some World Bank figures, so one that was dropped above is dropped there too.
  const left = (id: string, year: number, v: number) => (middle[id] ?? []).some(([y, x]) => y === year && Math.abs(x - v) < 0.1 && !b[id]?.some((r) => r[0] === y));
  const c = sound(Object.fromEntries(Object.entries(cia).map(([id, rows]) => [id, rows.filter(([y, v]) => !left(id, y, v))])));
  // The debt of every level of government can't be under half of the central government's alone.
  // A place where that happens again and again is reporting something else.
  for (const id of Object.keys(a)) {
    const m = new Map(b[id]), low = new Set(a[id].filter(([y, v]) => v < (m.get(y) ?? 0) / 2).map(([y]) => y));
    if (low.size > 1) delete a[id]; else a[id] = a[id].filter(([y]) => !low.has(y));
  }
  const fresh = new Date().getFullYear() - 4, values: Series["values"] = {}, by: NonNullable<Series["by"]> = {};
  for (const id of ids) {
    const found = ([[a, ALL_LEVELS], [b, CENTRAL], [c, CIA]] as const).flatMap(([t, source]) => (t[id]?.length ? [{ rows: t[id], source, last: t[id].at(-1)![0] }] : []));
    if (!found.length) continue;
    // The best definition with a recent figure, or else whichever is newest.
    const best = found.find((f) => f.last >= fresh) ?? found.reduce((x, y) => (y.last > x.last ? y : x));
    values[id] = best.rows.map(([y, v]) => [y, Number(v.toFixed(1))]);
    by[id] = best.source;
  }
  return { metricId: "government-debt", saved, ...(on && { fetched: on }), country: ALL_LEVELS, by, values };
}
