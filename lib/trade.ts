import type { Country } from "./countries";
import type { TrendFile, Trend } from "./trend";

// A practice trade: a list of positions, each on a country's stock fund or its currency.
export interface Leg { iso: string; side: "long" | "short"; kind: "stocks" | "currency"; amount: number }
export const MAX_LEGS = 6;
export const START_AMOUNT = 1000;
const MAX_AMOUNT = 1e9;
export const LONG = { classic: "#12c45f", colorblind: "#4a98c9" } as const;
export const SHORT = { classic: "#e2603a", colorblind: "#d97a27" } as const;

/** What can be traded for a country: a US-listed fund of its stocks, and its currency against the dollar. */
export const marketOf = (iso: string) => window.MacroExtras?.market(iso) ?? { fund: null, code: null };

export const clean = (amount: number) => (Number.isFinite(amount) ? Math.min(MAX_AMOUNT, Math.max(0, Math.round(amount))) : 0);

/** Tapping a country: first buy, then sell short, then remove. */
export function tap(legs: Leg[], place: Country): { legs: Leg[]; problem?: string } {
  const had = legs.find((l) => l.iso === place.iso3);
  if (had) return { legs: had.side === "long" ? legs.map((l) => (l === had ? { ...l, side: "short" } : l)) : legs.filter((l) => l !== had) };
  if (legs.length >= MAX_LEGS) return { legs, problem: `A trade can hold ${MAX_LEGS} countries. Remove one first.` };
  const { fund, code } = marketOf(place.iso3);
  if (!fund && !code) return { legs, problem: `${place.name} has no US-listed stock fund and no currency of its own to trade here.` };
  return { legs: [...legs, { iso: place.iso3, side: "long", kind: fund ? "stocks" : "currency", amount: START_AMOUNT }] };
}

/** For the address bar: JPN.l.s.1000,DEU.s.c.500 */
export const writeLegs = (legs: Leg[]) => legs.map((l) => [l.iso, l.side[0], l.kind[0], l.amount].join(".")).join(",");
export function readLegs(text: string): Leg[] {
  const seen = new Set<string>();
  return text.split(",").flatMap((t): Leg[] => {
    const m = /^([A-Z]{3})\.([ls])\.([sc])\.(\d{1,10})$/.exec(t);
    if (!m || seen.has(m[1])) return [];
    seen.add(m[1]);
    return [{ iso: m[1], side: m[2] === "l" ? "long" : "short", kind: m[3] === "s" ? "stocks" : "currency", amount: clean(+m[4]) }];
  }).slice(0, MAX_LEGS);
}

/** How the thing behind a position moved in the past year, if there is a figure. */
export const moveOf = (file: TrendFile | null, leg: Leg): Trend | null => (leg.kind === "stocks" ? file?.stocks[leg.iso] : file?.currencies[leg.iso]) ?? null;
export const gainOf = (leg: Leg, move: Trend) => (leg.amount * (leg.side === "long" ? 1 : -1) * move.year) / 100;
