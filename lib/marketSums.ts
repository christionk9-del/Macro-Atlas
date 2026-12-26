// The sums behind the market figures. Used by the server, which works from live prices, and by the
// scripts that write the saved copies, so both always agree. Imports types only: Node runs this file as it is.
import type { Trend } from "./trend";

export interface Market {
  asOf: string;
  /** Weekly for a year, then daily for the last days. */
  dates: string[];
  /** Currency code by country. */
  cur: Record<string, string>;
  /** Units of each currency for one US dollar, one per date. */
  fx: Record<string, (number | null)[]>;
  com: Record<string, [string, number][]>;
  us10y: [string, number][];
}
export interface StartTrend { label: string; note: string; change: number; at: string; line: number[]; iso3: string; section: string; topic?: string; item?: string }
interface Homes { countries: Record<string, { realYear?: number | null; at: string; real: [string, number][] }> }

const DAY = 864e5;
const pct = (a: number, b: number) => Number(((a / b - 1) * 100).toFixed(1));
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const monthNo = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

/** Stocks: the latest month of a country's share price index against its average over ten months. Keyed as given. */
export function stockTrends(shares: Record<string, [month: string, index: number][]>): Record<string, Trend> {
  const out: Record<string, Trend> = {};
  const newest = Math.max(...Object.values(shares).map((r) => (r.length ? monthNo(r.at(-1)![0]) : 0)));
  for (const [code, rows] of Object.entries(shares)) {
    if (rows.length < 13) continue;
    const at = rows.at(-1)![0], v = rows.map((r) => r[1]);
    // Every one of the last thirteen months must be there, and the last must be the newest or the one before.
    // An index that has stopped moving is no longer being updated.
    if (monthNo(at) - monthNo(rows.at(-13)![0]) !== 12 || monthNo(at) < newest - 1 || v.at(-1) === v.at(-2)) continue;
    // A national index hardly ever moves 30% in a month, so a jump like that is held back as a likely slip in the data.
    if (v.slice(-12).some((x, i) => Math.abs(x / v.at(i - 13)! - 1) > 0.3)) continue;
    out[code] = { at, off: pct(v.at(-1)!, mean(v.slice(-10))), year: pct(v.at(-1)!, v.at(-13)!) };
  }
  return out;
}

/** Currencies: today's value in dollars against its average over about forty weeks. Keyed by country. */
export function currencyTrends(m: Market): Record<string, Trend> {
  const out: Record<string, Trend> = {}, last = m.dates.at(-1)!;
  const weekly = m.dates.map((d, i) => [d, i] as const)
    .filter(([d], i, all) => i === 0 || i === all.length - 1 || +new Date(d) - +new Date(all[i - 1][0]) >= 6 * DAY)
    .filter(([d]) => +new Date(last) - +new Date(d) <= 280 * DAY).map(([, i]) => i);
  for (const [id, code] of Object.entries(m.cur)) {
    const s = m.fx[code];
    if (!s || code === "USD") continue;
    const value = weekly.flatMap((i) => (s[i]! > 0 ? [1 / s[i]!] : []));
    if (value.length < Math.max(35, weekly.length) || !(s[0]! > 0)) continue;
    out[id] = { at: last, code, off: pct(value.at(-1)!, mean(value)), year: pct(1 / s.at(-1)!, 1 / s[0]!) };
  }
  return out;
}

// The most traded currencies that have an economy of their own on the map.
const MAJOR: Record<string, [string, string]> = { JPY: ["JPN", "Japanese yen"], GBP: ["GBR", "British pound"], EUR: ["DEU", "Euro"], CNY: ["CHN", "Chinese yuan"], CAD: ["CAN", "Canadian dollar"], AUD: ["AUS", "Australian dollar"], NZD: ["NZL", "New Zealand dollar"], CHF: ["CHE", "Swiss franc"], SEK: ["SWE", "Swedish krona"], NOK: ["NOR", "Norwegian krone"], MXN: ["MEX", "Mexican peso"], BRL: ["BRA", "Brazilian real"], INR: ["IND", "Indian rupee"], KRW: ["KOR", "South Korean won"], ZAR: ["ZAF", "South African rand"], TRY: ["TUR", "Turkish lira"], PLN: ["POL", "Polish zloty"], IDR: ["IDN", "Indonesian rupiah"], THB: ["THA", "Thai baht"], CLP: ["CHL", "Chilean peso"], COP: ["COL", "Colombian peso"] };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const thin = (l: number[]) => {
  const step = Math.max(1, Math.floor(l.length / 24)), out = l.filter((_, i) => i % step === 0);
  if (out.at(-1) !== l.at(-1)) out.push(l.at(-1)!);
  const [a, b] = [Math.min(...out), Math.max(...out)];
  return out.map((v) => Math.round(((v - a) / (b - a || 1)) * 100));
};

/** The Trends list on the opening screen. */
export function startTrends(m: Market, housing: Homes, nameOf: (iso3: string) => string): StartTrend[] {
  const moves = Object.entries(MAJOR).filter(([c]) => m.fx[c]?.[0] && m.fx[c].at(-1)).map(([c, [iso3, name]]) => {
    const value = m.fx[c].flatMap((v) => (v ? [1 / v] : []));
    return { iso3, name, change: pct(value.at(-1)!, value[0]), line: value };
  }).sort((a, b) => b.change - a.change);
  const homes = Object.entries(housing.countries).filter(([, c]) => c.realYear != null)
    .map(([iso3, c]) => ({ iso3, change: c.realYear!, at: c.at, line: c.real.slice(-10).map((p) => p[1]) })).sort((a, b) => b.change - a.change);
  const com = (id: string) => { const s = m.com[id]; return { change: pct(s.at(-1)![1], s[0][1]), at: day(s.at(-1)![0]), line: s.map((p) => p[1]) }; };
  const fx = (x: (typeof moves)[number], note: string) => ({ label: x.name, note, change: x.change, at: day(m.dates.at(-1)!), line: x.line, iso3: x.iso3, section: "markets", topic: "currency" });
  const home = (x: (typeof homes)[number], note: string) => ({ label: `${nameOf(x.iso3)} homes`, note, change: x.change, at: x.at, line: x.line, iso3: x.iso3, section: "realestate" });
  return [
    { label: "Oil (WTI)", note: "Price", ...com("wti"), iso3: "USA", section: "markets", topic: "commodities", item: "wti" },
    { label: "Gold", note: "Price", ...com("gold"), iso3: "USA", section: "markets", topic: "commodities", item: "gold" },
    fx(moves[0], "Strongest major currency against the dollar"),
    fx(moves.at(-1)!, "Weakest major currency against the dollar"),
    home(homes[0], "Fastest-rising house prices, after inflation"),
    home(homes.at(-1)!, "Fastest-falling house prices, after inflation"),
  ].map((t) => ({ ...t, line: thin(t.line) }));
}

const FEWEST = 10; // companies. A median of a handful says little about a country.
const NYU_NAMES: Record<string, string> = { "Czech Republic": "Czechia", "Ivory Coast": "Côte d'Ivoire", Macau: "Macao", Macedonia: "North Macedonia", "Palestinian Authority": "Palestine", "Trinidad & Tobago": "Trinidad and Tobago", "Turks & Caicos Islands": "Turks and Caicos Islands" };
/** The P/E figures worth showing from one NYU Stern country table. Some places in it are not on the map. */
export function peFigures(rows: { country: string; companies: number; pe: number }[], idOf: (name: string) => string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const id = idOf(NYU_NAMES[r.country] ?? r.country);
    if (id && r.companies >= FEWEST && r.pe > 0) out[id] = Number(r.pe.toFixed(2));
  }
  return out;
}
