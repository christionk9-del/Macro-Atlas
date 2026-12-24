import saved from "@/lib/data/demographics.json";
import { complete, fromFile, peerPopulations, type CountryDemographics, type DemographicsFile, type Figure } from "@/lib/demographics";
import { latest } from "./worldBank";

const FILE = saved as unknown as DemographicsFile;

// Figures read live from the World Bank. Each one falls back to its saved value by itself, so
// one missing series never empties the panel. World Population Review has no public API: with
// licensed access, add an adapter here and read it before these.
const LIVE = {
  population: "SP.POP.TOTL",
  growth: "SP.POP.GROW",
  life: "SP.DYN.LE00.IN",
  birth: "SP.DYN.CBRT.IN",
  death: "SP.DYN.CDRT.IN",
  fertility: "SP.DYN.TFRT.IN",
  urban: "SP.URB.TOTL.IN.ZS",
  young: "SP.POP.0014.TO.ZS",
  working: "SP.POP.1564.TO.ZS",
  old: "SP.POP.65UP.TO.ZS",
} as const;
type LiveKey = keyof typeof LIVE;

/** `live` is false when any World Bank request failed. */
export async function getDemographics(iso3: string): Promise<{ data: CountryDemographics; live: boolean } | null> {
  if (!Object.hasOwn(FILE, iso3)) return null;
  if (iso3.startsWith("US-")) return { data: fromFile(FILE, iso3), live: true }; // The World Bank has no state figures.
  const record = { ...FILE[iso3] };

  const keys = Object.keys(LIVE) as LiveKey[];
  const series = await Promise.allSettled(keys.map((k) => latest(LIVE[k])));
  const live: Partial<Record<LiveKey, Record<string, { value: number; year: number }>>> = {};
  series.forEach((r, i) => {
    if (r.status === "fulfilled") live[keys[i]] = r.value;
    else console.error(`[World Bank] ${LIVE[keys[i]]} failed:`, r.reason);
  });

  const figure = (k: LiveKey): Figure | undefined => {
    const p = live[k]?.[iso3];
    return p && { v: p.value, y: p.year, s: "bank" };
  };
  for (const k of ["population", "growth", "life", "birth", "death", "fertility", "urban"] as const) {
    record[k] = figure(k) ?? record[k];
  }
  const [young, working, old] = [figure("young"), figure("working"), figure("old")];
  // Shares from different years, or a faulty reply, would not add up to 100.
  if (young?.v != null && working?.v != null && old?.v != null && Math.abs(young.v + working.v + old.v - 100) < 1) {
    record.ages = { v: [young.v, working.v, old.v], y: old.y, s: "bank" };
  }

  // The World Bank also reports regions, so only places on the map are ranked.
  const populations = peerPopulations(FILE, iso3, live.population);
  return { data: complete(record, populations), live: series.every((r) => r.status === "fulfilled") };
}
