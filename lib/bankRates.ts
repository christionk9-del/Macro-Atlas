// Central bank rates, each read from that bank's own published data. Used by the server and by the script
// that writes the saved copy. Imports types only: Node runs this file as it is.
import type { Series, SourceLink } from "./adapters/types";

type Day = [string, number]; // "2026-12-31" and the rate
interface Bank { places: string[]; source: SourceLink; read(from: string): Promise<Day[]> }

/** The year each country took up the euro. Before it, the European Central Bank's rate was not its own. */
const EURO: Record<string, number> = {
  AUT: 1999, BEL: 1999, FIN: 1999, FRA: 1999, DEU: 1999, IRL: 1999, ITA: 1999, LUX: 1999, NLD: 1999, PRT: 1999, ESP: 1999, GRC: 2001, SVN: 2007,
  CYP: 2008, MLT: 2008, SVK: 2009, EST: 2011, LVA: 2014, LTU: 2015, HRV: 2023, BGR: 2026,
};
const today = () => new Date().toISOString().slice(0, 10);
/** Asks twice, because some banks' servers now and then don't answer at first. */
async function get(url: string): Promise<Response> {
  const ask = () => fetch(url, { cache: "no-store", headers: { "User-Agent": "economy-globe/1.0" }, signal: AbortSignal.timeout(11_000) });
  const res = await ask().catch(ask);
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}
const text = async (url: string) => (await (await get(url)).text()).replace(/^\uFEFF/, "").trim().split(/\r?\n/);
const json = async (url: string): Promise<any> => (await get(url)).json();
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "04-Jan-2011" or "04 Jan 2011" as "2011-01-04". */
const named = (s: string) => { const [d, m, y] = s.split(/[- ]/), i = MONTHS.indexOf(m); return i < 0 ? "" : `${y}-${String(i + 1).padStart(2, "0")}-${d.padStart(2, "0")}`; };
/** An empty cell is a gap, not a zero. */
const num = (v: unknown) => (v == null || String(v).trim() === "" ? NaN : Number(String(v).replace(",", ".")));
/** For files that list only the changes: the last one in force still holds today. */
const holding = (rows: Day[]): Day[] => {
  const past = rows.filter(([d]) => d <= today()).sort((a, b) => a[0].localeCompare(b[0])), out: Day[] = [];
  past.forEach(([d, v], i) => {
    out.push([d, v]);
    const next = past[i + 1]?.[0].slice(0, 4) ?? today().slice(0, 4);
    for (let y = +d.slice(0, 4); y < +next; y++) out.push([`${y}-12-31`, v]);
  });
  if (past.length) out.push([today(), past.at(-1)![1]]);
  return out;
};

export const BANKS: Bank[] = [
  { places: Object.keys(EURO), source: { name: "European Central Bank, deposit facility rate", url: "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html" },
    read: async (from) => (await text(`https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?format=csvdata&detail=dataonly&startPeriod=${from}`)).slice(1).map((l) => { const c = l.split(","); return [c[8], num(c[9])]; }) },
  // One rate until December 2008, a range since. The top of the range is used.
  { places: ["USA"], source: { name: "New York Fed, top of the federal funds target range", url: "https://www.newyorkfed.org/markets/reference-rates/effr" },
    read: async (from) => (await json(`https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${from < "2000-07-03" ? "2000-07-03" : from}&endDate=${today()}`)).refRates.map((r: any) => [r.effectiveDate, num(r.targetRateTo ?? r.targetRateFrom)]) },
  { places: ["GBR"], source: { name: "Bank of England, Bank Rate", url: "https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp" },
    read: async (from) => { const [y] = from.split("-"); return (await text(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=01/Jan/${y}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`)).slice(1).map((l) => { const [d, v] = l.split(","); return [named(d), num(v)]; }); } },
  // The bank's data has no series for its target, so this is the market rate it steers.
  { places: ["JPN"], source: { name: "Bank of Japan, average overnight call rate", url: "https://www.stat-search.boj.or.jp/index_en.html" },
    read: async (from) => { const v = (await json(`https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=FM01&code=STRDCLUCON&startDate=${from.slice(0, 4)}01&endDate=${today().slice(0, 7).replace("-", "")}`)).RESULTSET[0].VALUES; return v.SURVEY_DATES.map((d: number, i: number) => [String(d).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), num(v.VALUES[i])]); } },
  { places: ["CAN"], source: { name: "Bank of Canada, target for the overnight rate", url: "https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/" },
    read: async (from) => (await json(`https://www.bankofcanada.ca/valet/observations/V39079/json?start_date=${from}`)).observations.map((o: any) => [o.d, num(o.V39079?.v)]) },
  { places: ["AUS"], source: { name: "Reserve Bank of Australia, cash rate target", url: "https://www.rba.gov.au/statistics/cash-rate/" },
    read: async () => (await text("https://www.rba.gov.au/statistics/tables/csv/f1-data.csv")).map((l) => l.split(",")).map((c): Day => [named(c[0]), num(c[1])]) },
  { places: ["CHE"], source: { name: "Swiss National Bank, SNB policy rate", url: "https://data.snb.ch/en/topics/snb/cube/snbgwdzid" },
    read: async (from) => (await text(`https://data.snb.ch/api/cube/snbgwdzid/data/csv/en?dimSel=D0(LZ)&fromDate=${from}`)).map((l) => l.replace(/"/g, "").split(";")).filter((c) => c[1] === "LZ").map((c) => [c[0], num(c[2])]) },
  { places: ["NOR"], source: { name: "Norges Bank, key policy rate", url: "https://www.norges-bank.no/en/topics/Statistics/Key-policy-rate/" },
    read: async (from) => { const [h, ...rows] = (await text(`https://data.norges-bank.no/api/data/IR/B.KPRA.SD.R?format=csv&startPeriod=${from}`)).map((l) => l.split(";")); const [d, v] = [h.indexOf("TIME_PERIOD"), h.indexOf("OBS_VALUE")]; return rows.map((r) => [r[d], num(r[v])]); } },
  { places: ["SWE"], source: { name: "Sveriges Riksbank, policy rate", url: "https://www.riksbank.se/en-gb/statistics/interest-rates-and-exchange-rates/" },
    read: async (from) => (await json(`https://api.riksbank.se/swea/v1/Observations/SECBREPOEFF/${from < "1994-06-01" ? "1994-06-01" : from}`)).map((o: any) => [o.date, num(o.value)]) },
  { places: ["POL"], source: { name: "National Bank of Poland, reference rate", url: "https://nbp.pl/en/monetary-policy/mpc-decisions/interest-rates/" },
    read: async () => holding([...(await (await get("https://static.nbp.pl/dane/stopy/stopy_procentowe_archiwum.xml")).text()).matchAll(/obowiazuje_od="([\d-]+)">\s*<pozycja\s+id="ref"\s+oprocentowanie="([\d,]+)"/g)].map((m) => [m[1], num(m[2])])) },
  { places: ["CZE"], source: { name: "Czech National Bank, two-week repo rate", url: "https://www.cnb.cz/en/faq/How-has-the-CNB-two-week-repo-rate-changed-over-time/" },
    read: async () => holding((await text("https://www.cnb.cz/cs/casto-kladene-dotazy/.galleries/vyvoj_repo_historie.txt")).slice(1).map((l) => { const [d, v] = l.split("|"); return [d.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), num(v)]; })) },
  { places: ["BRA"], source: { name: "Central Bank of Brazil, Selic target", url: "https://www.bcb.gov.br/en/monetarypolicy/selicrate" },
    // The service answers for ten years at most.
    read: async (from) => { const out: Day[] = [], end = +today().slice(0, 4); for (let y = Math.max(1999, +from.slice(0, 4)); y <= end; y += 9) out.push(...(await json(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=01/01/${y}&dataFinal=31/12/${Math.min(y + 8, end)}`)).map((o: any): Day => [o.data.split("/").reverse().join("-"), num(o.valor)])); return out; } },
  { places: ["ISR"], source: { name: "Bank of Israel, interest rate", url: "https://www.boi.org.il/en/economic-roles/monetary-policy/" },
    read: async (from) => { const [h, ...rows] = (await text(`https://edge.boi.gov.il/FusionEdgeServer/sdmx/v2/data/dataflow/BOI.STATISTICS/BR/1.0/MNT_RIB_BOI_D?format=csv&startPeriod=${from}`)).map((l) => l.split(",")); const [d, v] = [h.indexOf("TIME_PERIOD"), h.indexOf("OBS_VALUE")]; return rows.filter((r) => r[0] === "MNT_RIB_BOI_D").map((r) => [r[d], num(r[v])]); } },
  { places: ["ZAF"], source: { name: "South African Reserve Bank, SARB Policy Rate", url: "https://www.resbank.co.za/en/home/what-we-do/statistics/key-statistics/current-market-rates" },
    read: async (from) => (await json(`https://custom.resbank.co.za/SarbWebApi/WebIndicators/Shared/GetTimeseriesObservations/MMRD002A/${from}/${today()}`)).map((o: any) => [o.Period.slice(0, 10), num(o.Value)]) },
  { places: ["HKG"], source: { name: "Hong Kong Monetary Authority, base rate", url: "https://www.hkma.gov.hk/eng/data-publications-and-research/data-and-statistics/daily-monetary-statistics/" },
    read: async (from) => { const out: Day[] = []; for (let at = 0; at < 20_000; at += 1000) { const rows: { end_of_date: string; disc_win_base_rate: unknown }[] = (await json(`https://api.hkma.gov.hk/public/market-data-and-statistics/daily-monetary-statistics/daily-figures-interbank-liquidity?pagesize=1000&offset=${at}&fields=end_of_date,disc_win_base_rate`)).result.records; out.push(...rows.map((r): Day => [r.end_of_date, num(r.disc_win_base_rate)])); if (rows.length < 1000 || rows.at(-1)!.end_of_date < from) break; } return out; } },
];

type Saved = Pick<Series, "values" | "by" | "dates">;
/** The rate at the end of each year, and now. A bank that doesn't answer keeps its saved figures and their date. */
export async function readRates(from: string, saved: Saved | null, saves: string | null): Promise<Series> {
  const values: Series["values"] = { ...saved?.values }, dates: Record<string, string> = { ...saved?.dates }, by = Object.fromEntries(BANKS.flatMap((b) => b.places.map((p) => [p, b.source])));
  let read = 0;
  await Promise.all(BANKS.map(async (bank) => {
    try {
      const rows = (await bank.read(from)).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && d >= from && d <= today() && Number.isFinite(v)).sort((a, b) => a[0].localeCompare(b[0]));
      const last = rows.at(-1);
      if (!last || Date.now() - +new Date(last[0]) > 45 * 864e5) throw new Error(`nothing recent, last ${last?.[0]}`);
      const ends = new Map(rows.map(([d, v]) => [+d.slice(0, 4), v]));
      for (const id of bank.places) {
        const old = (saved?.values[id] ?? []).filter(([y]) => !ends.has(y));
        values[id] = [...old, ...ends].filter(([y]) => y >= (EURO[id] ?? 0)).sort((a, b) => a[0] - b[0]) as [number, number][];
        dates[id] = last[0];
      }
      read++;
    } catch (err) { console.error(`[rates] ${bank.source.name}:`, err instanceof Error ? err.message : err); }
  }));
  if (!read) throw new Error("No central bank answered");
  const on = today();
  return { metricId: "policy-rate", saved: saves, ...(saves ? {} : { fetched: on }), latest: true, country: { name: "Central banks", url: "https://www.macromaps.tech/rankings/policy-rate" }, by, dates, values };
}
