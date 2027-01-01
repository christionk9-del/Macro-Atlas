"use client";

import { useState } from "react";
import { Chart } from "@/components/Chart";
import type { Country } from "@/lib/countries";
import { formatValue } from "@/lib/metrics";
import { cite } from "@/lib/exportImage";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";
import { paths } from "@/lib/paths";
import { HomeCosts } from "./HomeCosts";

type Points = [number, number][];
/** For sale now and a year ago, median asking price now and a year ago, median days listed now and a year ago. */
type Listings = [number, number, number, number, number, number];
interface CountryHousing {
  at?: string; real?: Points; nominal?: Points; realYear?: number; nominalYear?: number;
  own?: [number, number, number | null, number | null]; over?: [number, number]; rate?: [string, number];
  ownUs?: [string, number, number]; list?: Listings;
}
interface StateHousing { at: string; index: Points; year: number; value?: number; own?: number; list?: Listings }
interface Housing { saved: string; listingsMonth: string; countries: Record<string, CountryHousing>; states: Record<string, StateHousing> }

const HOUSING_SOURCES = {
  bis: ["Bank for International Settlements", "https://data.bis.org/topics/RPP"],
  fhfa: ["FHFA House Price Index", "https://www.fhfa.gov/data/hpi"],
  census: ["US Census Bureau", "https://www.census.gov/housing/hvs/"],
  acs: ["US Census Bureau, 2020 to 2024 survey", "https://www.census.gov/programs-surveys/acs"],
  eurostat: ["Eurostat", "https://ec.europa.eu/eurostat/databrowser/view/ilc_lvho02/default/table"],
  ecb: ["European Central Bank", "https://data.ecb.europa.eu"],
  realtor: ["Realtor.com® Economic Research", "https://www.realtor.com/research/data/"],
} as const;

const loadHousing = () => getJson(paths.housing) as Promise<Housing>;
const signed = (v: number) => `${v > 0 ? "+" : ""}${formatValue(v, "percent")}`;
const plain = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 1 });

/** Realtor.com's address for a place: its US site by state, or its international site by two-letter code. */
/** Places with no page of their own there: no country code, or one that opens all of Australia. */
const NO_REALTOR_PAGE = new Set(["SOL", "CYN", "KAS", "IOA", "ATC"]);
export function realtorLink(place: Country): string {
  if (place.kind === "state") {
    const slug = place.iso3 === "US-DC" ? "Washington_DC" : place.name.replace(/\s+/g, "-");
    return `https://www.realtor.com/realestateandhomes-search/${slug}`;
  }
  if (place.iso3 === "USA") return "https://www.realtor.com/";
  return `https://www.realtor.com/international/${place.iso2 && !NO_REALTOR_PAGE.has(place.iso3) ? `${place.iso2.toLowerCase()}/` : ""}`;
}

function HousingSource({ id, note }: { id: keyof typeof HOUSING_SOURCES; note?: string }) {
  const [name, url] = HOUSING_SOURCES[id];
  return (
    <p className="mt-1 text-xs text-mute">
      <a href={url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{name}</a>{note}
    </p>
  );
}

function HousingRow({ label, note, value, change }: { label: string; note?: string; value: string; change?: string }) {
  return (
    <div className="flex justify-between gap-3 border-t border-line py-2.5">
      <span>{label}{note && <span className="block text-xs text-mute">{note}</span>}</span>
      <span className="shrink-0 text-right"><b className="tabular-nums">{value}</b>{change && <span className="block text-xs text-mute tabular-nums">{change}</span>}</span>
    </div>
  );
}

function HousePrices({ name, points, at, change, base, source, note }: { name: string; points: Points; at: string; change?: number; base: string; source: keyof typeof HOUSING_SOURCES; note?: string }) {
  const [year, setYear] = useState<number | null>(null);
  const shown = points.find(([y]) => y === year) ?? points.at(-1)!;
  return (
    <>
      <div className="flex justify-between gap-2 text-[13px] text-mute">
        <span>Price index, {base}</span>
        <span className={`tabular-nums ${year != null ? "text-ink" : ""}`}>{year ?? at}</span>
      </div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[26px] leading-tight font-bold tracking-tight tabular-nums">{plain(shown[1])}</p>
        {year == null && change != null && <span className="shrink-0 rounded-md bg-gold/12 px-2 py-1 text-xs font-medium text-gold">{signed(change)} in a year</span>}
      </div>
      {points.length > 1 && <Chart lines={[{ name, color: "#6aaeff", points }]} format={plain} height={100} onScrub={setYear}
        save={{ title: `${name}: House price index`, subtitle: `Price index, ${base}${note ?? ""}`, freeOnly: source === "bis", sources: [cite(HOUSING_SOURCES[source][0], points.map((p) => p[0]))] }} />}
      <HousingSource id={source} note={note} />
    </>
  );
}

export function RealEstateSection({ place }: { place: Country }) {
  const { data, failed, retry } = useCountryData(place.iso3, loadHousing);
  const [real, setReal] = useState(true);
  const box = "px-4 py-3 text-[13.5px] leading-snug";
  const state = place.kind === "state";
  const country = state ? undefined : data?.countries[place.iso3];
  const us = state ? data?.states[place.iso3] : undefined;
  const list = country?.list ?? us?.list;
  const head = "mb-2 text-[13.5px] font-semibold";
  const block = "border-t border-line pt-3";
  const gap = { marginTop: 16 };

  return (
    <div className={box}>
      <h4 className={head}>Homes for sale</h4>
      <a href={realtorLink(place)} target="_blank" rel="noreferrer" style={{ minHeight: 44, background: "#24406b" }}
        className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 font-semibold hover:brightness-125">
        <span>{NO_REALTOR_PAGE.has(place.iso3) ? "See homes around the world on Realtor.com" : `${place.name}: see homes on Realtor.com`}</span><span aria-hidden="true">↗</span>
      </a>
      {NO_REALTOR_PAGE.has(place.iso3) && <p className="mt-2 text-xs text-mute">Realtor.com has no page for {place.name}.</p>}
      {!state && place.iso3 !== "USA" && !NO_REALTOR_PAGE.has(place.iso3) && (
        <p className="mt-2 text-xs text-mute">
          Realtor.com does not have listings in every country. If the page is empty, try{" "}
          <a href="https://www.realtor.com/international/" target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">all countries</a>.
        </p>
      )}
      {list && data && (
        <div style={{ marginTop: 12 }}>
          {([["For sale", "Homes listed, not yet under contract", "count", 0], ["Median asking price", undefined, "exact", 2], ["Median days listed", undefined, "count", 4]] as const).map(([label, note, kind, i]) => (
            <HousingRow key={label} label={label} note={note}
              value={(kind === "exact" ? "$" : "") + list[i].toLocaleString("en-US")}
              change={i === 4 ? `${list[5]} a year earlier` : `${signed((list[i] / list[i + 1] - 1) * 100)} in a year`} />
          ))}
          <HousingSource id="realtor" note={`, ${data.listingsMonth}, through FRED`} />
        </div>
      )}

      <HomeCosts place={place} />

      {failed ? (
        <p className={block} style={gap}>Housing figures did not load. <button type="button" onClick={retry} className="underline">Try again</button></p>
      ) : !data ? <p className="mt-3 text-mute">Loading</p> : (
        <>
          <div className={block} style={gap}>
            <h4 className={head}>House prices over time</h4>
            {us ? (
              <HousePrices name={place.name} points={us.index} at={us.at} change={us.year} base="1980 = 100" source="fhfa" note=", before inflation. Houses with standard mortgages." />
            ) : country?.real && country.nominal ? (
              <>
                <div className="mb-3 flex gap-1 rounded-lg bg-white/5 p-1" role="group" aria-label="Price measure">
                  {([[true, "After inflation"], [false, "Before inflation"]] as const).map(([v, label]) => (
                    <button key={label} type="button" aria-pressed={real === v} onClick={() => setReal(v)} style={real === v ? { background: "#24406b" } : undefined}
                      className={`flex-1 rounded-md px-2 py-1.5 text-xs ${real === v ? "font-semibold" : "text-mute hover:text-ink"}`}>{label}</button>
                  ))}
                </div>
                <HousePrices key={String(real)} name={place.name} points={real ? country.real : country.nominal} at={country.at!}
                  change={real ? country.realYear : country.nominalYear} base="2010 = 100" source="bis" note={`, ${real ? "after" : "before"} inflation`} />
              </>
            ) : <p className="text-mute">No data. The BIS publishes prices for 57 countries, and this isn’t one of them.</p>}
          </div>

          {(us || country?.own || country?.ownUs || country?.rate || country?.over) && (
            <div style={gap}>
              <h4 className={head}>Owning a home</h4>
              {us && us.value != null && <HousingRow label="Median home value" note="What owners say their home is worth" value={`$${us.value.toLocaleString("en-US")}`} />}
              {us && us.own != null && <HousingRow label="Households that own" value={formatValue(us.own, "percent")} />}
              {us && <HousingSource id="acs" />}
              {country?.ownUs && (
                <>
                  <HousingRow label="Households that own" note={country.ownUs[0]} value={formatValue(country.ownUs[1], "percent")} />
                  <HousingRow label="Rentals standing empty" note={country.ownUs[0]} value={formatValue(country.ownUs[2], "percent")} />
                  <HousingSource id="census" />
                </>
              )}
              {country?.own && (
                <HousingRow label="People in a home they own" note={`${country.own[0]}${country.own[3] != null ? `. ${formatValue(country.own[3], "percent")} have a mortgage` : ""}`} value={formatValue(country.own[1], "percent")} />
              )}
              {country?.over && <HousingRow label="People overburdened by housing" note={`${country.over[0]}. Housing takes over 40% of income`} value={formatValue(country.over[1], "percent")} />}
              {(country?.own || country?.over) && <HousingSource id="eurostat" />}
              {country?.rate && (
                <div style={{ marginTop: 10 }}>
                  <HousingRow label="New mortgage rate" note={`Average, ${country.rate[0]}`} value={`${country.rate[1].toFixed(2)}%`} />
                  <HousingSource id="ecb" />
                </div>
              )}
            </div>
          )}
          {place.iso3 === "USA" && <p className="mt-3 text-xs text-mute">Pick a state to see its listings and prices.</p>}
        </>
      )}
    </div>
  );
}
