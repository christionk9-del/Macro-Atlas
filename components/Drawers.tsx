"use client";

import { createContext, use } from "react";
import type { Country, Kind } from "@/lib/countries";
import { bandColors, bandOf, formatValue, metricById, metricsFor, pointAt, sourceOf, stopsFor, type PaletteName } from "@/lib/metrics";
import { cite } from "@/lib/exportImage";
import { freeOnly } from "@/lib/exportable";
import type { EraState, Question } from "@/lib/questions";
import { IS_STATIC } from "@/lib/paths";
import { rankingOf } from "@/lib/site";
import { useSeries } from "@/lib/useSeries";
import { Chart } from "./Chart";
import { Flag } from "./CountryPanel";
import { Eras } from "./Eras";
import { Icon } from "./icons";
import { PlaceSearch } from "./TopBar";

/** Opens Save and share over a drawer. Set by the globe page. */
export const SaveOver = createContext<(() => void) | null>(null);

export function Shell({ title, saves = false, wide = false, half = false, onClose, children }: { title: string; /** Offers Save and share, because the drawer covers the usual button. */ saves?: boolean; wide?: boolean; /** On a phone, leave the globe showing above. */ half?: boolean; onClose: () => void; children: React.ReactNode }) {
  const over = use(SaveOver);
  return (
    <section role="dialog" aria-label={title}
      className={`glass absolute inset-x-2 bottom-3 z-20 flex flex-col rounded-xl md:inset-x-auto md:top-16 md:right-3 md:max-h-[calc(100dvh-5rem)] ${half ? "max-md:max-h-[62dvh]" : "max-md:top-16"} ${wide ? "md:bottom-auto md:w-140 md:max-w-[calc(100vw-360px)]" : "md:w-84"}`}>
      <header className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="mr-auto text-base font-bold">{title}</h2>
        {saves && over && <button type="button" onClick={over} aria-label="Save and share" title="Save and share" className="grid size-9 place-items-center rounded-lg text-mute hover:bg-white/10 hover:text-ink"><Icon name="save" className="size-[18px]" /></button>}
        <button type="button" onClick={onClose} aria-label={`Close ${title}`} className="grid size-9 place-items-center rounded-lg text-mute hover:bg-white/10 hover:text-ink"><Icon name="close" className="size-[18px]" /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
    </section>
  );
}

function MetricSelect({ value, onChange, kind }: { value: string; onChange: (id: string) => void; kind: Kind }) {
  return (
    <label className="relative block">
      <span className="sr-only">Measure</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-full appearance-none rounded-lg border border-line bg-card px-3 text-sm font-medium">
        {metricsFor(kind).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
      <Icon name="down" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-mute" />
    </label>
  );
}

export function Rankings({ peers, kind, metricId, onMetric, year, palette, selected, onPick, onClose }: {
  peers: Country[]; kind: Kind; metricId: string; onMetric: (id: string) => void; year: number; palette: PaletteName;
  selected: Country | null; onPick: (c: Country) => void; onClose: () => void;
}) {
  const metric = metricById(metricId)!;
  const series = useSeries(metricId);
  const rows = peers.flatMap((c) => { const p = pointAt(series ?? undefined, c.iso3, year); return p ? [{ c, p }] : []; })
    .sort((a, b) => (metric.goodWhen === "low" ? a.p.value - b.p.value : b.p.value - a.p.value));
  const top = Math.max(...rows.map((r) => Math.abs(r.p.value)), 1);
  const colors = bandColors(metric, palette);
  return (
    <Shell title={kind === "state" ? "US state rankings" : "World rankings"} saves onClose={onClose}>
      <MetricSelect value={metricId} onChange={onMetric} kind={kind} />
      <p className="py-2.5 text-xs text-mute">
        {series === undefined ? "Loading" : rows.length ? `${rows.length} places, ${metric.goodWhen === "low" ? "lowest" : "highest"} first, ${year} or the latest year before it` : `No figures for ${year}. Move the timeline to a later year.`}
        {!IS_STATIC && <>{rows.length > 0 && "."} <a href={rankingOf(metricId, kind)} className="text-ink underline decoration-white/40 underline-offset-2">Full page</a></>}
      </p>
      <ol>
        {rows.map(({ c, p }, i) => (
          <li key={c.iso3}>
            <button type="button" onClick={() => onPick(c)} className={`w-full rounded-md px-2 py-1.5 text-left hover:bg-white/8 ${c === selected ? "bg-[#152845]" : ""}`}>
              <span className="flex items-center gap-2.5 text-[13px]">
                <span className="w-7 text-right text-mute tabular-nums">{i + 1}</span><Flag country={c} className="h-3.5 w-5" />
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {p.year !== year && <span className="text-xs text-mute tabular-nums">{p.year}</span>}
                <b className="font-semibold tabular-nums">{formatValue(p.value, metric.format)}</b>
              </span>
              <span className="mt-1 ml-9 block h-1 rounded-full bg-white/8"><span className="block h-full rounded-full" style={{ width: `${Math.max(1, (Math.abs(p.value) / top) * 100)}%`, background: colors[bandOf(stopsFor(metric, kind), p.value)] }} /></span>
            </button>
          </li>
        ))}
      </ol>
    </Shell>
  );
}

export const COLORS = ["#6aaeff", "#e9bd62", "#e07fa8", "#69d1a5"];
export function Compare({ places, chosen, onChosen, eras, onEras, mode, onMode, measure, onMeasure, question, year, onClose }: {
  /** What the places are compared by. */ measure: string; onMeasure: (id: string) => void;
  places: Country[]; chosen: Country[]; onChosen: (c: Country[]) => void; eras: EraState; onEras: (e: EraState) => void;
  mode: "places" | "eras"; onMode: (m: "places" | "eras") => void; question: Question | null; year: number; onClose: () => void;
}) {
  // Once someone changes the places, years or measure, the question no longer describes what is shown.
  const changed = !!question && "eras" in question && (eras.measure !== question.eras.measure || eras.sides.some((s, i) => s.place.iso3 !== question.eras.sides[i][0] || s.start !== question.eras.sides[i][1]));
  return (
    <Shell title={changed ? "Compare eras" : question?.ask ?? "Compare"} saves wide half={!!question} onClose={onClose}>
      {question ? !changed && <p className="mb-3 text-[13.5px] text-mute">{question.note}</p> : (
        <div role="group" aria-label="Compare" className="mb-3 flex gap-1 rounded-lg bg-white/5 p-1">
          {([["places", "Same years"], ["eras", "Different eras"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => onMode(id)} className="flex-1 rounded-md px-2 py-1.5 text-[13px] text-mute hover:text-ink aria-pressed:bg-[#24406b] aria-pressed:font-semibold aria-pressed:text-ink">{label}</button>
          ))}
        </div>
      )}
      {mode === "eras" ? <Eras places={places} value={eras} onChange={onEras} />
        : <SameYears places={places} chosen={chosen} onChosen={onChosen} year={year} metricId={measure} setMetricId={onMeasure} />}
    </Shell>
  );
}

function SameYears({ places, chosen, onChosen, year, metricId, setMetricId }: { places: Country[]; chosen: Country[]; onChosen: (c: Country[]) => void; year: number; metricId: string; setMetricId: (id: string) => void }) {
  // Measures without state figures stay out of the list once a state is being compared.
  const kind: Kind = chosen.some((c) => c.kind === "state") ? "state" : "country";
  const id = metricsFor(kind).some((m) => m.id === metricId) ? metricId : "gdp-per-capita";
  const metric = metricById(id)!;
  const series = useSeries(id);
  const pointsOf = (c: Country) => (series?.values[c.iso3] ?? []).filter(([y]) => y >= 1990 && y <= year);
  return (
    <>
      <ul className="mb-3 flex flex-wrap gap-2">
        {chosen.map((c, i) => (
          <li key={c.iso3} className="flex items-center gap-2 rounded-lg border border-line bg-card py-1 pr-1 pl-2.5 text-[13px]">
            <span className="size-2.5 rounded-full" style={{ background: COLORS[i] }} />{c.name}
            <button type="button" onClick={() => onChosen(chosen.filter((x) => x !== c))} aria-label={`Remove ${c.name}`} className="grid size-7 place-items-center rounded text-mute hover:text-ink"><Icon name="close" className="size-3.5" /></button>
          </li>
        ))}
      </ul>
      {chosen.length < 4 && <div className="mb-3"><PlaceSearch places={places.filter((p) => !chosen.includes(p))} onPick={(c) => onChosen([...chosen, c])} placeholder={chosen.length ? "Add another place" : "Add a country or US state"} /></div>}
      {chosen.length > 0 && (
        <>
          <MetricSelect value={id} onChange={setMetricId} kind={kind} />
          <div className="my-4">
            {series && <Chart height={170} format={(v) => formatValue(v, metric.format)}
              lines={chosen.map((c, i) => ({ name: c.name, color: COLORS[i], points: pointsOf(c) }))}
              save={{ title: `${metric.label}: ${chosen.map((c) => c.name).join(", ")}`, freeOnly: freeOnly(id), sources: [...new Set(chosen.flatMap((c) => sourceOf(series, c.iso3)?.name ?? []))]
                .map((s) => cite(s, chosen.filter((c) => sourceOf(series, c.iso3)?.name === s).flatMap((c) => pointsOf(c).map((p) => p[0])))) }} />}
          </div>
          <CompareTable chosen={chosen} kind={kind} year={year} />
        </>
      )}
    </>
  );
}

function CompareTable({ chosen, kind, year }: { chosen: Country[]; kind: Kind; year: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead><tr className="text-left text-mute"><th className="py-2 pr-3 font-normal">Measure</th>{chosen.map((c) => <th key={c.iso3} className="py-2 pl-3 text-right font-semibold text-ink">{c.name}</th>)}</tr></thead>
        <tbody>{metricsFor(kind).map((m) => <CompareRow key={m.id} id={m.id} chosen={chosen} year={year} />)}</tbody>
      </table>
    </div>
  );
}
/** `sourced` names who published the figures, under the label. */
export function CompareRow({ id, chosen, year, sourced = false }: { id: string; chosen: Country[]; year: number; sourced?: boolean }) {
  const metric = metricById(id)!;
  const series = useSeries(id);
  return (
    <tr className="border-t border-line">
      <th className="py-2 pr-3 text-left font-normal">{metric.label}{sourced && series && chosen[0] && <span className="block text-xs text-mute">{[...new Set(chosen.flatMap((c) => sourceOf(series, c.iso3)?.name ?? []))].join(", ")}</span>}</th>
      {chosen.map((c) => {
        const p = pointAt(series ?? undefined, c.iso3, year);
        return <td key={c.iso3} className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{p ? <><b className="font-semibold">{formatValue(p.value, metric.format)}</b> <span className="text-xs text-mute max-sm:block">{p.year}</span></> : <span className="text-mute">{series === undefined ? "" : "No data"}</span>}</td>;
      })}
    </tr>
  );
}

export function Info({ palette, onPalette, spin, onSpin, onClose }: { palette: PaletteName; onPalette: (p: PaletteName) => void; spin: boolean; onSpin: (on: boolean) => void; onClose: () => void }) {
  const link = "underline decoration-white/40 underline-offset-2";
  return (
    <Shell title="About the data" onClose={onClose}>
      <div className="space-y-3 text-[13px] leading-relaxed text-ink/90">
        <p>Every figure shows its source and year. Nothing is estimated here: a gap reads &ldquo;No data&rdquo;.</p>
        <ul className="space-y-2">
          <li><a className={link} href="https://data.worldbank.org" target="_blank" rel="noreferrer">World Bank</a>: GDP, inflation, population and government debt (CC BY 4.0). Where it has no debt figure, the CIA&rsquo;s is shown.</li>
          <li><a className={link} href="https://github.com/factbook/factbook.json" target="_blank" rel="noreferrer">CIA World Factbook</a>: growth, jobs, trade, budgets, society and history. It closed in February 2026.</li>
          <li>Central bank rates: each bank&rsquo;s own published data, for the US, the euro area, the UK, Japan, Canada, Australia, Switzerland, Norway, Sweden, Poland, Czechia, Brazil, Israel, South Africa and Hong Kong. Other places show &ldquo;No data&rdquo;.</li>
          <li><a className={link} href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a>: some city populations (CC BY 4.0).</li>
          <li><a className={link} href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">Natural Earth</a>: borders, which show who controls an area in practice.</li>
          <li>US states: Bureau of Economic Analysis (GDP), Census Bureau (people, income, work, language) and Bureau of Labor Statistics (unemployment). State histories were written for this app, so check them against the linked articles.</li>
          <li><a className={link} href="https://github.com/fawazahmed0/exchange-api" target="_blank" rel="noreferrer">Open exchange rates</a>: currencies, gold and silver. Oil and gas prices are from the US Energy Information Administration. {IS_STATIC ? "These are saved copies, and each shows its date." : "They update by themselves, and each shows its date."}</li>
          {window.MACRO_FILES && <li><a className={link} href="https://www.tradingview.com" target="_blank" rel="noreferrer">TradingView</a>: charts of stock funds, currencies, bond yields and commodities, loaded from its site when you open Markets. Prices may be delayed. Bond yields are from the Federal Reserve and the OECD.</li>}
          {window.MacroExtras?.canLive && <li>Webull: country stock funds and headlines, loaded live through your own connection.</li>}
          {window.MACRO_FILES && <li>Headlines: public feeds of the US Federal Reserve, Bureau of Economic Analysis, European Central Bank, Bank of England, UK Office for National Statistics and World Trade Organization.</li>}
          <li>Nothing here is investment advice.</li>
          {!IS_STATIC && <li><a className={link} href="/privacy">Privacy policy</a> and <a className={link} href="/support">support</a>.</li>}
          <li>UN Office on Drugs and Crime: homicide, by way of DataHub. FBI: US and state crime reported to police in 2025.</li>
          <li>Real estate: Bank for International Settlements (house prices by country), Federal Housing Finance Agency (house prices by state), Realtor.com® Economic Research (US listings, through FRED), Eurostat and the Census Bureau (home ownership) and the European Central Bank (mortgage rates).</li>
          <li>Average home prices: Census Bureau (US), Eurostat (Europe) and HM Land Registry (UK). Rents: Census Bureau, Eurostat (capital cities) and the Office for National Statistics (UK).</li>
          <li><a className={link} href="https://www.worldbank.org/en/publication/worldwide-governance-indicators" target="_blank" rel="noreferrer">Worldwide Governance Indicators</a>: rule of law and control of corruption (World Bank).</li>
          <li><a className={link} href="https://pages.stern.nyu.edu/~adamodar/" target="_blank" rel="noreferrer">Aswath Damodaran, NYU Stern</a>: typical price-to-earnings ratio of listed companies by country.</li>
          <li>Bull and bear maps: worked out here from OECD share prices and open exchange rates. They are not TradingView&rsquo;s ratings, which it does not let other sites color a map with. Open a country&rsquo;s Markets to see those.</li>
          <li>Earth pictures: NASA, Copernicus Sentinel-2 by EOX (2016, about 10 m a pixel) and, in the US, aerial photographs from the US Geological Survey. Mountains are from the open Terrain Tiles on AWS. They are not live.</li>
        </ul>
        <label className="flex cursor-pointer items-center justify-between border-t border-line pt-3">Color-blind safe maps
          <input type="checkbox" checked={palette === "colorblind"} onChange={(e) => onPalette(e.target.checked ? "colorblind" : "classic")} className="size-4 accent-signal" /></label>
        <label className="flex cursor-pointer items-center justify-between">Turn slowly when idle
          <input type="checkbox" checked={spin} onChange={(e) => onSpin(e.target.checked)} className="size-4 accent-signal" /></label>
      </div>
    </Shell>
  );
}
