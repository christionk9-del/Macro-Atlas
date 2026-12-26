import { unstable_cache } from "next/cache";
import type { Headline } from "@/lib/extras";

// Headlines from the feeds that central banks and official bodies publish for other sites to show.
// Titles are theirs, word for word. Each feed stands alone, so one that is down is simply left out.
const DAY_MS = 864e5;
interface Feed { source: string; url: string; host: string; skip?: RegExp }
const FEEDS: Feed[] = [
  { source: "US Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml", host: "federalreserve.gov", skip: /enforcement action|approval of application|discount rate meetings/i },
  { source: "US Bureau of Economic Analysis", url: "https://apps.bea.gov/rss/rss.xml", host: "bea.gov" },
  // "Name: subject" is a speech or an interview.
  { source: "European Central Bank", url: "https://www.ecb.europa.eu/rss/press.html", host: "ecb.europa.eu", skip: /^[^:]{4,80}: |^decisions taken by the governing council|consolidated financial statement/i },
  { source: "Bank of England", url: "https://www.bankofengland.co.uk/rss/news", host: "bankofengland.co.uk", skip: /court of directors|money market committee|^bank of england statement:|transcript|appointment/i },
  { source: "UK Office for National Statistics", url: "https://www.ons.gov.uk/releasecalendar?rss", host: "ons.gov.uk", skip: /time series/i },
  { source: "World Trade Organization", url: "https://www.wto.org/library/rss/latest_news_e.xml", host: "wto.org", skip: /\bgives? (CHF|EUR|USD|SEK|AUD)\b/i },
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (s: string) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (dec || hex ? String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)) : NAMED[name.toLowerCase()] ?? all))
  .replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Item = Headline & { time: number };
export function readFeed(xml: string, feed: Feed): Item[] {
  const out: Item[] = [];
  for (const [item] of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const part = (tag: string) => plain(item.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] ?? "");
    const title = part("title"), sent = part("pubDate"), time = Date.parse(sent);
    // The day as the publisher wrote it, so a morning release keeps its date everywhere.
    const day = sent.match(/(\d{1,2}) (\w{3})\w* (\d{4})/), month = day ? MONTHS.indexOf(day[2]) : -1;
    let url: URL;
    try { url = new URL(part("link")); } catch { continue; }
    if (!title || !day || month < 0 || Number.isNaN(time) || feed.skip?.test(title)) continue;
    if (url.protocol !== "https:" || !(url.hostname === feed.host || url.hostname.endsWith(`.${feed.host}`))) continue;
    url.pathname = url.pathname.replace(/^\/{2,}/, "/");
    out.push({ title, url: url.href, source: feed.source, time, at: `${day[3]}-${String(month + 1).padStart(2, "0")}-${day[1].padStart(2, "0")}` });
  }
  return out;
}

const fetchFeed = unstable_cache(async (i: number): Promise<Item[]> => {
  const res = await fetch(FEEDS[i].url, { cache: "no-store", headers: { "User-Agent": "economy-globe/1.0" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  const items = readFeed(await res.text(), FEEDS[i]);
  if (!items.length) throw new Error("sent no headlines");
  return items.sort((a, b) => b.time - a.time).slice(0, 10);
}, ["news-feed-2"], { revalidate: 1800 });

export interface News { saved: string; items: Headline[]; official?: boolean }
/** The newest official headlines from the past three weeks, at most three from each source. Null when too few feeds answer. */
export async function getNews(): Promise<News | null> {
  const found = await Promise.all(FEEDS.map((f, i) => fetchFeed(i).catch((err) => { console.error(`[news] ${f.source}:`, err instanceof Error ? err.message : err); return null; })));
  if (found.filter(Boolean).length < 2) return null;
  const now = Date.now();
  // Release calendars also list what is still to come.
  const items = found.flatMap((list) => (list ?? []).filter((n) => n.time <= now && now - n.time < 21 * DAY_MS).slice(0, 3))
    .sort((a, b) => b.time - a.time).slice(0, 12).map(({ time: _, ...n }) => n);
  return items.length < 3 ? null : { saved: new Date(now).toISOString().slice(0, 10), items, official: true };
}
