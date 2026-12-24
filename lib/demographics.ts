/** Where a figure comes from. */
export type SourceId = "bank" | "cia" | "geonames" | "census" | "cdc" | "wikipedia" | "calculated";

/** `t` replaces the number where a place has more than one, as for the West Bank and Gaza. */
export interface Figure { v: number | null; t?: string; y: number | null; s: SourceId }
export interface Ages { v: [number, number, number]; y: number | null; s: SourceId }
export interface Groups { items?: { n: string; p: string }[]; text?: string; note?: string; y: number | null; s: SourceId }
export interface City { n: string; p: number; cap?: boolean; y: number | null; s: SourceId }

/** One country in lib/data/demographics.json, written by scripts/build-demographics.mjs. */
export interface DemographicsRecord {
  /** Page name on worldpopulationreview.com, where there is one. */
  wpr: string | null;
  population?: Figure;
  populationText?: string;
  growth?: Figure;
  /** Year and population, every five years. */
  trend?: [number, number][];
  /** Land area in square kilometers. */
  area?: number;
  medianAge?: Figure;
  ages?: Ages;
  life?: Figure;
  birth?: Figure;
  death?: Figure;
  fertility?: Figure;
  urban?: Figure;
  languages?: Groups;
  religions?: Groups;
  ethnic?: Groups;
  cities: City[];
}
export type DemographicsFile = Record<string, DemographicsRecord>;

export interface CountryDemographics extends DemographicsRecord {
  density?: Figure;
  rank?: { place: number; of: number };
}

export const SOURCES: Record<Exclude<SourceId, "calculated">, { name: string; url: string }> = {
  bank: { name: "World Bank", url: "https://data.worldbank.org/indicator/SP.POP.TOTL" },
  cia: { name: "CIA World Factbook", url: "https://github.com/factbook/factbook.json" },
  geonames: { name: "GeoNames", url: "https://www.geonames.org" },
  census: { name: "Census Bureau", url: "https://data.census.gov" },
  cdc: { name: "CDC", url: "https://www.cdc.gov/nchs/state-stats/index.html" },
  wikipedia: { name: "Wikipedia table", url: "https://en.wikipedia.org/wiki/List_of_U.S._states_and_territories_by_religiosity" },
};

export const wprUrl = (slug: string | null) =>
  `https://worldpopulationreview.com/${slug?.startsWith("states/") ? slug : slug ? `countries/${slug}` : "countries"}`;

const isState = (id: string) => id.startsWith("US-");
/** Populations to rank a place against: states with states, countries with countries. */
export const peerPopulations = (file: DemographicsFile, id: string, live?: Record<string, { value: number }>) =>
  Object.entries(file).flatMap(([k, r]) => (isState(k) === isState(id) ? live?.[k]?.value ?? r.population?.v ?? [] : []));

/** Adds the two figures that are worked out rather than looked up: density and world rank. */
export function complete(record: DemographicsRecord, populations: Iterable<number>): CountryDemographics {
  const people = record.population?.v;
  if (!people) return record;
  let place = 1;
  let of = 0;
  for (const p of populations) {
    of++;
    if (p > people) place++;
  }
  return {
    ...record,
    rank: { place, of },
    density: record.area ? { v: people / record.area, y: record.population!.y, s: "calculated" } : undefined,
  };
}

export function fromFile(file: DemographicsFile, iso3: string): CountryDemographics {
  return complete(file[iso3], peerPopulations(file, iso3));
}
