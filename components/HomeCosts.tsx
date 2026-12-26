"use client";

import type { Country } from "@/lib/countries";
import { paths } from "@/lib/paths";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";

/** Label, US dollars, and the local figure where it is not dollars. */
type Row = [string, number, number?];
interface Price { year: number; usd: number; median?: number | null; local?: number; cur?: string; rate?: number; src: keyof typeof SOURCES; note?: string; types?: Row[] }
interface Rent { at: string; src: keyof typeof SOURCES; city?: string; cur?: string; rate?: number; rateAt?: string; all?: number | null; allLocal?: number; rows: Row[] }
interface HomesFile { places: Record<string, { price?: Price; rent?: Rent }> }

const SOURCES = {
  census: ["US Census Bureau, American Community Survey", "https://www.census.gov/programs-surveys/acs"],
  sales: ["Eurostat home sales", "https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_hsva/default/table"],
  rents: ["Eurostat city rents", "https://ec.europa.eu/eurostat/databrowser/view/prc_colc_rents/default/table"],
  land: ["HM Land Registry", "https://www.gov.uk/government/collections/uk-house-price-index-reports"],
  ons: ["Office for National Statistics", "https://www.ons.gov.uk/economy/inflationandpriceindices/datasets/priceindexofprivaterentsukmonthlypricestatistics"],
} as const;

const load = () => getJson(paths.homes) as Promise<HomesFile>;
const usd = (v: number) => `$${v.toLocaleString("en-US")}`;
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const when = (at: string) => (at.length > 4 ? new Date(`${at}-15T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : at);
const perUnit = (rate: number) => `$${(1 / rate).toFixed(2)}`;

function Line({ label, note, row, cur, strong }: { label: string; note?: string; row: Row; cur?: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-2">
      <dt className={strong ? "font-semibold" : ""}>{label}{note && <span className="block text-xs font-normal text-mute">{note}</span>}</dt>
      <dd className="shrink-0 text-right tabular-nums"><b>{usd(row[1])}</b>{cur && row[2] != null && <span className="block text-xs text-mute">{cur}{row[2].toLocaleString("en-US")}</span>}</dd>
    </div>
  );
}
function From({ src, children }: { src: keyof typeof SOURCES; children?: React.ReactNode }) {
  const [name, url] = SOURCES[src];
  return <p className="mt-1 text-xs text-mute"><a href={url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{name}</a>{children}</p>;
}

/** Average home price and rent by type of home, in US dollars. */
export function HomeCosts({ place }: { place: Country }) {
  const { data, failed, retry } = useCountryData(place.iso3, load);
  const head = "mb-1 text-[13.5px] font-semibold";
  const block = "mt-4 border-t border-line pt-3";
  if (failed) return <p className={block}>Prices and rents did not load. <button type="button" onClick={retry} className="underline">Try again</button></p>;
  if (!data) return <p className={`${block} text-mute`}>Loading</p>;
  const { price, rent } = data.places[place.iso3] ?? {};
  return (
    <>
      <div className={block}>
        <h4 className={head}>Average home price</h4>
        {price ? (
          <>
            <dl>
              <Line strong label="Average" note={`${price.year}${price.note ? `, ${price.note}` : ""}`} row={["", price.usd, price.local]} cur={price.cur} />
              {price.median && <Line label="Median" note={`${price.year}. Half are worth more, half less`} row={["", price.median]} />}
              {price.types?.map((t) => <Line key={t[0]} label={t[0]} row={t} cur={price.cur} />)}
            </dl>
            <From src={price.src}>
              {price.src === "census" ? `, ${price.year}. What owners say their homes are worth: total value divided by the number of homes.`
                : price.src === "sales" ? `, ${price.year}. Total paid for homes divided by the number sold.` : `, UK House Price Index, mean of the 12 months of ${price.year}.`}
              {price.rate && price.cur && ` In dollars at the ${price.year} average of ${perUnit(price.rate)} to ${price.cur}1 (World Bank).`}
            </From>
          </>
        ) : <p className="text-mute">No data. No official average price was found for {place.name}.</p>}
      </div>
      <div className={block}>
        <h4 className={head}>Monthly rent by type of home{rent?.city ? `, ${rent.city}` : ""}</h4>
        {rent ? (
          <>
            <dl>
              {rent.all != null && <Line strong label={rent.src === "census" ? "All rentals, median" : "All rentals, average"} row={["", rent.all, rent.allLocal]} cur={rent.cur} />}
              {rent.rows.map((r) => <Line key={r[0]} label={r[0]} row={r} cur={rent.cur} />)}
            </dl>
            <From src={rent.src}>
              {`, ${when(rent.at)}. `}
              {rent.src === "census" ? "Medians, with basic utilities." : rent.src === "ons" ? "Averages for private rentals across the UK." : `Averages for ${rent.city} only, not the whole country.`}
              {rent.rate && rent.cur && ` In dollars, to the nearest $10, at ${perUnit(rent.rate)} to ${rent.cur}1 on ${day(rent.rateAt!)} (open exchange rates).`}
            </From>
          </>
        ) : <p className="text-mute">No data. No official rents by type of home were found for {place.name}.</p>}
      </div>
    </>
  );
}
