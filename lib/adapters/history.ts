import records from "@/lib/data/history.json";
import { fromFile, wikipediaUrl, type CountryHistory, type HistoryRecord, type Source } from "@/lib/history";

const WEEK = 60 * 60 * 24 * 7;
const FACTBOOK_RECORDS = records as Record<string, HistoryRecord>;

/** A source of the short written history. The dated events always come from the Factbook. */
interface SummaryAdapter {
  name: string;
  isEnabled(): boolean;
  getSummary(record: HistoryRecord): Promise<{ paragraphs: string[]; source: Source }>;
}

// Wikipedia's Action API, the interface MediaWiki documents for reading article introductions.
const wikipedia: SummaryAdapter = {
  name: "Wikipedia",
  isEnabled: () => true,
  async getSummary({ wikipedia: title }) {
    const query = new URLSearchParams({
      action: "query", prop: "extracts", exintro: "1", explaintext: "1", redirects: "1",
      titles: title, format: "json", formatversion: "2",
    });
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${query}`, {
      // Wikimedia asks every app to say who it is.
      headers: { "User-Agent": process.env.APP_USER_AGENT || "MacroAtlas/0.1 (set APP_USER_AGENT to your contact address)" },
      next: { revalidate: WEEK },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
    const body = (await res.json()) as { query?: { pages?: { title: string; extract?: string }[] } };
    const page = body.query?.pages?.[0];
    const paragraphs = page?.extract?.split("\n").map((p) => p.trim()).filter(Boolean) ?? [];
    if (!page || !paragraphs.length) throw new Error(`Wikipedia has no introduction for ${title}`);
    return { paragraphs, source: { name: "Wikipedia", url: wikipediaUrl(page.title), note: "CC BY-SA 4.0" } };
  },
};

// Order is preference. Britannica goes first once you have a key: its API documentation is
// only given to licensees, so the adapter has to be written against the version they send you.
const summaries: SummaryAdapter[] = [wikipedia];

/** `live` is false when a source that should have answered did not. */
export async function getHistory(iso3: string): Promise<{ history: CountryHistory; live: boolean } | null> {
  const record = Object.hasOwn(FACTBOOK_RECORDS, iso3) ? FACTBOOK_RECORDS[iso3] : null;
  if (!record) return null;
  const base = fromFile(record);
  for (const adapter of summaries) {
    if (!adapter.isEnabled()) continue;
    try {
      const { paragraphs, source } = await adapter.getSummary(record);
      return { history: { ...base, summary: paragraphs, summarySource: source }, live: true };
    } catch (err) {
      console.error(`[${adapter.name}] ${iso3} failed:`, err);
    }
  }
  return { history: base, live: false }; // The Factbook text ships with the app, so there is always an answer.
}
