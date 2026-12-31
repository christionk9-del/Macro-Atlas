import "server-only";
import type { Metadata } from "next";
import { getSeries } from "./adapters";
import type { Series } from "./adapters/types";
import type { CountryProps, Kind } from "./countries";
import economy from "./data/economy.json";
import file from "./data/places.json";
import { LAST_YEAR, METRICS, metricById, metricsFor, pointAt, sourceOf, type Metric, type Point } from "./metrics";
import { SITE, slugOf } from "./site";

// Everything the written pages share: places, figures, ranks and search details.
export type Place = Pick<CountryProps, "iso3" | "iso2" | "name" | "region" | "capital"> & { kind: Kind };
export const PLACES = file as Place[];
export const COUNTRIES = PLACES.filter((p) => p.kind === "country");
export const STATES = PLACES.filter((p) => p.kind === "state");
export const peersOf = (kind: Kind) => (kind === "state" ? STATES : COUNTRIES);
export const findPlace = (kind: Kind, slug: string) => peersOf(kind).find((p) => slugOf(p.name) === slug);
export const byId = (id: string) => PLACES.find((p) => p.iso3 === id)!;

/** The newest year the maps show. Each figure is the latest at or up to three years before it. */
export const YEAR = LAST_YEAR;

const THE = /^(United |Isle of|District of|Falkland|Democratic Rep|Netherlands|Philippines|Bahamas|Gambia|Maldives|Comoros|Seychelles|Vatican)|Republic$|(Solomon|Marshall|Cayman|Cook|Faeroe|Mariana|Pitcairn|Virgin|Caicos) Islands$/;
/** The name as it reads inside a sentence. */
export const inText = (p: Place) => (THE.test(p.name) ? `the ${p.name}` : p.name);
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

// Building hundreds of pages asks for the same figures each time, so each process keeps them for ten minutes.
const kept = new Map<string, { at: number; series: Promise<Series> }>();
export function figures(id: string): Promise<Series> {
  const had = kept.get(id);
  if (had && Date.now() - had.at < 600_000) return had.series;
  const series = getSeries(metricById(id)!);
  kept.set(id, { at: Date.now(), series });
  return series;
}

export interface Row { place: Place; point: Point; rank: number }
/** Places with a figure, in the same order as the app's rankings: lowest first where low is good. */
export function ranked(series: Series, metric: Metric, kind: Kind): Row[] {
  const rows = peersOf(kind).flatMap((place) => { const point = pointAt(series, place.iso3, YEAR); return point ? [{ place, point, rank: 0 }] : []; })
    .sort((a, b) => (metric.goodWhen === "low" ? a.point.value - b.point.value : b.point.value - a.point.value));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].point.value === r.point.value ? rows[i - 1].rank : i + 1; });
  return rows;
}

export interface Measured { metric: Metric; series: Series; rows: Row[]; row?: Row; source?: { name: string; url: string } }
export async function measuresOf(place: Place): Promise<Measured[]> {
  return Promise.all(metricsFor(place.kind).map(async (metric) => {
    const series = await figures(metric.id);
    const rows = ranked(series, metric, place.kind);
    return { metric, series, rows, row: rows.find((r) => r.place === place), source: sourceOf(series, place.iso3) };
  }));
}

/** Uninhabited reefs and the like have almost no figures. Their pages exist but stay out of search. */
export async function hasEnough(place: Place): Promise<boolean> {
  const facts = Object.values((economy as Record<string, Record<string, unknown[]>>)[place.iso3] ?? {}).flat().length;
  return facts >= 5 || (await measuresOf(place)).filter((m) => m.row).length >= 3;
}

export function seo(path: string, title: string, description: string, index = true): Metadata {
  const image = { url: "/og.png", width: 1200, height: 630, alt: "The Macro Atlas globe at night with glowing borders" };
  return {
    title, description, alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "Macro Atlas", type: "website", locale: "en_US", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}
export const absolute = (path: string) => SITE + path;

/** Pairs people often compare. Each gets a page. */
const PAIRS = [
  ["US-TX", "US-CA"], ["US-FL", "US-TX"], ["US-NY", "US-CA"], ["US-FL", "US-CA"], ["US-NY", "US-TX"], ["US-NY", "US-FL"], ["US-WA", "US-OR"], ["US-NC", "US-SC"],
  ["USA", "CHN"], ["CHN", "IND"], ["CHN", "JPN"], ["USA", "RUS"], ["USA", "IND"], ["USA", "CAN"], ["USA", "MEX"], ["USA", "GBR"], ["DEU", "FRA"], ["GBR", "FRA"], ["GBR", "DEU"],
  ["JPN", "KOR"], ["PRK", "KOR"], ["IND", "PAK"], ["BRA", "MEX"], ["BRA", "ARG"], ["AUS", "CAN"], ["AUS", "NZL"], ["ESP", "ITA"], ["NGA", "ZAF"], ["RUS", "UKR"], ["VNM", "THA"], ["SGP", "HKG"], ["CHE", "NOR"],
];
export const COMPARISONS = PAIRS.map(([a, b]) => ({ a: byId(a), b: byId(b), slug: `${slugOf(byId(a).name)}-vs-${slugOf(byId(b).name)}` }));

/** What each measure means, in a sentence. */
export const MEANING: Record<string, string> = {
  gdp: "Gross domestic product is the value of everything produced in a year. These figures are nominal, in current US dollars.",
  "gdp-per-capita": "GDP divided by the number of people, in current US dollars. It says how much is produced per person, not what a typical person earns.",
  "gdp-growth": "How much the economy grew or shrank in a year, after taking out inflation.",
  inflation: "How much consumer prices rose in a year. A negative figure means prices fell.",
  unemployment: "The share of people in the labor force who are looking for work and have none.",
  "trade-balance": "Exports minus imports of goods and services, as a share of GDP. A negative figure means a deficit.",
  "policy-rate": "The interest rate a central bank sets to steer borrowing costs. Past years show the rate at the end of the year, and the latest shows the rate now. Countries that use the euro share the European Central Bank's rate. Each bank picks its own kind of rate, and the source under each figure says which. For Japan it is the market rate the bank steers, because its data has no figure for its target.",
  "government-debt": "What a government owes, as a share of what the country produces in a year. Where the World Bank has it, the figure covers every level of government at the end of the year. Elsewhere it covers the central government only, or is the CIA's figure. The source under each figure says which. Countries also differ in what they count, so treat small gaps as rough.",
  homicide: "Intentional homicides per 100,000 people in a year.",
  "violent-crime": "Violent crimes reported to police per 100,000 people in a year.",
  "property-crime": "Property crimes reported to police per 100,000 people in a year.",
  "rule-of-law": "How far people trust and keep to the rules, from 0 to 100. It covers the police, the courts, property rights, contracts and the chance of crime. The World Bank combines surveys and expert ratings, so small gaps between places mean little.",
  corruption: "How well public power is kept from being used for private gain, from 0 to 100. A higher score means less corruption. The World Bank combines surveys and expert ratings, so small gaps between places mean little.",
  pe: "The price-to-earnings ratio: what investors pay for each dollar a company earned in the past year. This is the middle value among a country's listed companies. Lower means cheaper and higher means more expensive, but a low ratio can also mean investors expect trouble. Each figure is from early January and is shown under the year that had just ended. Countries with fewer than ten companies are left out.",
  "home-price": "The average price of a home in US dollars. For the US it is the total value of homes people own and live in, divided by their number. In Europe it is the total paid for homes in a year divided by the number sold. For the UK it is the average selling price in the Land Registry index. These are measured differently, so treat the gaps between countries as rough.",
  rent: "The median monthly rent with basic utilities, in US dollars. Half of renters pay more and half pay less.",
  "house-prices": "How much house prices changed in a year, before taking out inflation.",
  population: "The number of people living in a place.",
};
export { METRICS };
