import type { Kind } from "./countries";
import { metricsFor } from "./metrics";
import { TREND_LAYERS } from "./trend";

/** One line in the measure list. */
export interface Choice { id: string; label: string; group: string; words: string }

// The group each measure sits under, and other words people type for it. A new measure with no line here goes under "More".
const ABOUT: Record<string, [group: string, words: string]> = {
  earth: ["Maps", "plain satellite night lights"],
  political: ["Maps", "borders countries names"],
  "bulls-stocks": ["Maps", "bullish bearish equities shares market trend"],
  "bulls-currencies": ["Maps", "bullish bearish fx forex currencies exchange rate trend"],
  gdp: ["Economy", "gross domestic product economy size output"],
  "gdp-per-capita": ["Economy", "gross domestic product per person income wealth rich poor"],
  "gdp-growth": ["Economy", "gross domestic product recession expansion"],
  unemployment: ["Economy", "jobs jobless labor labour work employment"],
  "trade-balance": ["Economy", "exports imports deficit surplus"],
  "government-debt": ["Economy", "public sovereign national borrowing deficit"],
  inflation: ["Prices and money", "cpi consumer prices cost of living"],
  "policy-rate": ["Prices and money", "central bank interest rates policy monetary fed federal reserve ecb boe boj repo cash base funds"],
  pe: ["Prices and money", "price earnings valuation shares equities cheap expensive"],
  "home-price": ["Homes", "house housing real estate property cost"],
  "house-prices": ["Homes", "home housing real estate property growth"],
  rent: ["Homes", "housing apartment tenant lease"],
  homicide: ["Safety and government", "murder crime killing"],
  "violent-crime": ["Safety and government", "assault robbery murder police"],
  "property-crime": ["Safety and government", "theft burglary police"],
  "rule-of-law": ["Safety and government", "law enforcement justice governance"],
  corruption: ["Safety and government", "bribery governance transparency"],
  population: ["People", "people inhabitants demographics"],
};
const GROUPS = ["Maps", "Economy", "Prices and money", "Homes", "Safety and government", "People", "More"];

/** Everything that can be picked for the world or the US states, in the order it is shown. */
export function choicesFor(kind: Kind, maps: boolean): Choice[] {
  const plain = maps ? [{ id: "earth", label: "Earth view" }, { id: "political", label: "Political" }, ...(kind === "country" ? TREND_LAYERS : [])] : [];
  return [...plain, ...metricsFor(kind)]
    .map(({ id, label }) => ({ id, label, group: ABOUT[id]?.[0] ?? "More", words: ABOUT[id]?.[1] ?? "" }))
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
}

const plain = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Choices where every typed word starts a word in the name or its other words. A match in the name comes first. */
export function findChoices(all: Choice[], typed: string): Choice[] {
  const wanted = plain(typed).split(/[^a-z0-9]+/).filter(Boolean);
  if (!wanted.length) return typed.trim() ? [] : all;
  const starts = (text: string) => { const words = plain(text).split(/[^a-z0-9]+/); return wanted.every((w) => words.some((x) => x.startsWith(w))); };
  return all.flatMap((c) => (starts(c.label) ? [{ c, n: 0 }] : starts(`${c.label} ${c.words}`) ? [{ c, n: 1 }] : [])).sort((a, b) => a.n - b.n).map((x) => x.c);
}
