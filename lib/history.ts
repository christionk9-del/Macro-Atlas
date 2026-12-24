import type { CountryProps } from "./countries";

/** One country in lib/data/history.json, written by scripts/build-history.mjs. */
export interface HistoryRecord {
  wikipedia: string;
  /** True where the text was written for this app, as for US states. */
  own?: boolean;
  summary: string[];
  timeline: { when: string; text: string }[];
  conflicts: { when: string | null; text: string }[];
  government: Partial<Record<"type" | "capital" | "independence" | "constitution" | "status" | "holiday", string | null>>;
}

export interface Source { name: string; url: string; note: string }

export interface CountryHistory extends HistoryRecord {
  summarySource: Source;
  source: Source;
}

export const FACTBOOK: Source = {
  name: "CIA World Factbook",
  url: "https://github.com/factbook/factbook.json",
  note: "archived February 2026",
};

export const wikipediaUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
/** Britannica publishes no list of its article addresses, so this opens its search. */
export const britannicaUrl = (c: Pick<CountryProps, "name">) =>
  `https://www.britannica.com/search?query=${encodeURIComponent(`history of ${c.name}`)}`;

const ownText = (r: HistoryRecord): Source => ({ name: `Check it against ${r.wikipedia}`, url: wikipediaUrl(r.wikipedia), note: "written for Macro Atlas" });

export function fromFile(r: HistoryRecord): CountryHistory {
  const source = r.own ? ownText(r) : FACTBOOK;
  return { ...r, summarySource: source, source };
}
