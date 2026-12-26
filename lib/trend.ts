import type { PaletteName } from "./metrics";
import { paths } from "./paths";
import { getJson } from "./getJson";

// The bull and bear maps: how far a price is above or below its own recent average.
export interface Trend { at: string; /** Percent above or below the average. */ off: number; /** Change in a year, percent. */ year: number; code?: string }
export interface TrendFile { saved: string; from: string; stocks: Record<string, Trend>; currencies: Record<string, Trend> }
export type TrendKind = "stocks" | "currencies";

export const TREND_LAYERS: { id: string; kind: TrendKind; label: string }[] = [
  { id: "bulls-stocks", kind: "stocks", label: "Bull/bear: stocks" },
  { id: "bulls-currencies", kind: "currencies", label: "Bull/bear: currency" },
];
export const trendLayer = (id: string) => TREND_LAYERS.find((t) => t.id === id);
export const loadTrend = () => getJson(paths.trend) as Promise<TrendFile>;

export const BANDS = ["Strongly bearish", "Bearish", "Flat", "Bullish", "Strongly bullish"] as const;
/** Percent from the average where a band starts: mild, then strong. Currencies move less than stocks. */
export const LIMITS: Record<TrendKind, [number, number]> = { stocks: [1, 5], currencies: [0.5, 3] };
const COLORS: Record<PaletteName, string[]> = {
  classic: ["#c4262e", "#f09a4a", "#ecd267", "#a5d160", "#12c45f"],
  colorblind: ["#a04400", "#f2b872", "#e4e4dc", "#9ecae1", "#1c66ad"],
};
export const trendColors = (palette: PaletteName) => COLORS[palette];
export function trendBand(t: Trend, kind: TrendKind): number {
  const [mild, strong] = LIMITS[kind];
  const size = Math.abs(t.off) >= strong ? 2 : Math.abs(t.off) >= mild ? 1 : 0;
  return 2 + Math.sign(t.off) * size;
}
export const trendMonth = (at: string) => (at.length > 7
  ? new Date(`${at}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
  : new Date(`${at}-15T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }));
export const TREND_SOURCE: Record<TrendKind, () => { name: string; url: string }> = {
  stocks: () => ({ name: "OECD share prices", url: "https://data-explorer.oecd.org/vis?df[ds]=dsDisseminateFinalDMZ&df[id]=DSD_STES%40DF_FINMARK&df[ag]=OECD.SDD.STES" }),
  currencies: () => ({ name: "Open exchange rates (fawazahmed0)", url: "https://github.com/fawazahmed0/exchange-api" }),
};
