import type { Series } from "./adapters/types";
import type { Kind } from "./countries";

// Every map, chart and ranking is defined here. Add an entry and it appears everywhere.
export type Format = "usd" | "percent" | "count" | "rate" | "score" | "interest";
type Stops = [number, number, number, number, number, number];

export interface Metric {
  id: string;
  label: string;
  /** World Bank indicator code. Left out where the saved file is the only source. */
  indicator?: string;
  /** The source's page about it, where that is not the indicator's own page. */
  about?: string;
  format: Format;
  /** Six cut points make seven color bands, lowest value to highest. Left out where there are only state figures. */
  stops?: Stops;
  /** Cut points for US states. Left out where there are no state figures. */
  stateStops?: Stops;
  /** Which end is green. "neither" uses one color from dark to light. */
  goodWhen: "high" | "low" | "neither";
}

const WGI = "https://www.worldbank.org/en/publication/worldwide-governance-indicators";
export const METRICS: Metric[] = [
  { id: "gdp", label: "GDP", indicator: "NY.GDP.MKTP.CD", format: "usd", stops: [1e10, 5e10, 2e11, 5e11, 1e12, 3e12], stateStops: [75e9, 15e10, 3e11, 5e11, 9e11, 2e12], goodWhen: "high" },
  { id: "gdp-per-capita", label: "GDP per capita", indicator: "NY.GDP.PCAP.CD", format: "usd", stops: [1500, 4000, 8000, 15000, 30000, 60000], stateStops: [60000, 67000, 74000, 82000, 90000, 100000], goodWhen: "high" },
  { id: "gdp-growth", label: "Real GDP growth", indicator: "NY.GDP.MKTP.KD.ZG", format: "percent", stops: [-1, 0, 1, 2.5, 4, 6], stateStops: [0, 0.8, 1.4, 2, 2.5, 3], goodWhen: "high" },
  { id: "inflation", label: "Inflation", indicator: "FP.CPI.TOTL.ZG", format: "percent", stops: [2, 3, 5, 8, 15, 30], goodWhen: "low" },
  { id: "policy-rate", label: "Central bank interest rate", format: "interest", stops: [0.5, 2, 3, 4, 6, 10], goodWhen: "neither" },
  { id: "unemployment", label: "Unemployment", indicator: "SL.UEM.TOTL.ZS", format: "percent", stops: [3, 4.5, 6, 8, 11, 16], stateStops: [2.6, 3.1, 3.6, 4.1, 4.6, 5.2], goodWhen: "low" },
  { id: "trade-balance", label: "Trade balance, % of GDP", indicator: "NE.RSB.GNFS.ZS", format: "percent", stops: [-20, -10, -3, 3, 8, 15], goodWhen: "high" },
  { id: "government-debt", label: "Government debt, % of GDP", format: "percent", stops: [20, 35, 50, 65, 80, 110], goodWhen: "neither" },
  { id: "homicide", label: "Homicide rate", format: "rate", stops: [0.7, 1.2, 2, 4, 8, 18], goodWhen: "low" },
  { id: "violent-crime", label: "Violent crime rate", format: "rate", stateStops: [205, 230, 260, 325, 385, 430], goodWhen: "low" },
  { id: "property-crime", label: "Property crime rate", format: "rate", stateStops: [1050, 1250, 1400, 1500, 1650, 1800], goodWhen: "low" },
  { id: "rule-of-law", label: "Rule of law score (police, courts)", indicator: "GOV_WGI_RL.SC", about: WGI, format: "score", stops: [40, 48, 54, 62, 70, 78], goodWhen: "high" },
  { id: "corruption", label: "Corruption control score", indicator: "GOV_WGI_CC.SC", about: WGI, format: "score", stops: [26, 34, 42, 50, 60, 72], goodWhen: "high" },
  { id: "pe", label: "Stock P/E ratio (cheap or expensive)", format: "score", stops: [9, 11, 13, 16, 19, 23], goodWhen: "low" },
  { id: "home-price", label: "Average home price", format: "usd", stops: [100e3, 150e3, 200e3, 300e3, 400e3, 500e3], stateStops: [300e3, 350e3, 400e3, 450e3, 550e3, 650e3], goodWhen: "neither" },
  { id: "rent", label: "Typical monthly rent", format: "usd", stateStops: [1050, 1150, 1300, 1500, 1700, 1850], goodWhen: "neither" },
  { id: "house-prices", label: "House prices, yearly change", format: "percent", stops: [-2, 0, 2, 5, 8, 12], stateStops: [1.5, 2.5, 3.5, 4.5, 5.5, 6.2], goodWhen: "neither" },
  { id: "population", label: "Population", indicator: "SP.POP.TOTL", format: "count", stops: [1e6, 5e6, 15e6, 4e7, 1e8, 3e8], stateStops: [1e6, 2e6, 4e6, 6e6, 9e6, 15e6], goodWhen: "neither" },
];
export const metricById = (id: string) => METRICS.find((m) => m.id === id);
export const metricsFor = (kind: Kind) => METRICS.filter((m) => (kind === "state" ? m.stateStops : m.stops));
export const stopsFor = (m: Metric, kind: Kind) => ((kind === "state" && m.stateStops) || m.stops || m.stateStops)!;

// Worst to best.
export const PALETTES = {
  classic: ["#c4262e", "#e2603a", "#f09a4a", "#ecd267", "#a5d160", "#4fbf5b", "#12e06a"],
  colorblind: ["#a04400", "#d97a27", "#f2b872", "#e4e4dc", "#9ecae1", "#4a98c9", "#1c66ad"],
} as const;
const ONE_COLOR = ["#17305c", "#1f4684", "#2a5fae", "#3f7dd3", "#669fe8", "#97c1f5", "#d3e5fd"];
export type PaletteName = keyof typeof PALETTES;
export const NO_DATA = "#232c3d";

/** Seven colors ordered from the lowest value band to the highest. */
export function bandColors(metric: Metric, palette: PaletteName): string[] {
  if (metric.goodWhen === "neither") return ONE_COLOR;
  const c = [...PALETTES[palette]];
  return metric.goodWhen === "high" ? c : c.reverse();
}
export function bandOf(stops: number[], value: number): number {
  const i = stops.findIndex((s) => value < s);
  return i === -1 ? stops.length : i;
}

/** The first and last years on the timeline. */
export const FIRST_YEAR = 1990;
export const LAST_YEAR = 2025;
/** A figure still counts for a year if it is at most this many years older. */
const MAX_AGE = 3;
export interface Point { year: number; value: number }
export function pointAt(series: Series | undefined, id: string, year: number): Point | null {
  const s = series?.values[id];
  if (!s) return null;
  const upTo = series.latest && year >= LAST_YEAR ? Infinity : year;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i][0] <= upTo) return s[i][0] >= year - MAX_AGE ? { year: s[i][0], value: s[i][1] } : null;
  }
  return null;
}

/** The cheap and expensive filter: thirds of the countries with a P/E ratio that year. */
export const PRICES = ["cheap", "average", "expensive"] as const;
export type Price = (typeof PRICES)[number];
export function priceOf(series: Series | null | undefined, year: number): (value: number) => Price {
  const all = Object.keys(series?.values ?? {}).flatMap((id) => pointAt(series!, id, year)?.value ?? []).sort((a, b) => a - b);
  const [low, high] = [all[Math.floor(all.length / 3)], all[Math.floor((all.length * 2) / 3)]];
  return (v) => (v < low ? "cheap" : v < high ? "average" : "expensive");
}

/** Who published a place's figures. */
export const sourceOf = (series: Series, id: string) =>
  series.by?.[id] ?? (id.startsWith("US-") ? series.state : series.filled?.ids.includes(id) ? series.filled.source : series.country);

export function formatValue(value: number, format: Format): string {
  const minus = value < 0 ? "\u2212" : "";
  const a = Math.abs(value);
  if (format === "percent") return `${minus}${a.toFixed(a >= 100 ? 0 : 1)}%`;
  if (format === "interest") return `${minus}${a.toFixed(2)}%`;
  if (format === "score") return a.toFixed(1);
  if (format === "rate") return `${minus}${a.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: a < 1 ? 2 : 1 })}`;
  if (format === "count") return `${minus}${Math.round(a).toLocaleString("en-US")}`;
  for (const [size, suffix] of [[1e12, "T"], [1e9, "B"], [1e6, "M"]] as const) {
    if (a >= size) return `${minus}$${(a / size).toFixed(a / size >= 100 ? 1 : 2)}${suffix}`;
  }
  return `${minus}$${Math.round(a).toLocaleString("en-US")}`;
}
export function formatStop(value: number, format: Format): string {
  if (format === "percent" || format === "interest") return `${String(value).replace("-", "\u2212")}%`;
  const sign = format === "usd" ? "$" : "";
  if (format === "usd" && value < 10_000) return `$${value.toLocaleString("en-US")}`;
  for (const [size, suffix] of [[1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) if (value >= size) return `${sign}${value / size}${suffix}`;
  return `${sign}${value}`;
}
