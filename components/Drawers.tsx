"use client";

import { useState } from "react";
import type { Country, Kind } from "@/lib/countries";
import { bandColors, bandOf, formatValue, metricById, metricsFor, pointAt, stopsFor, type PaletteName } from "@/lib/metrics";
import { useSeries } from "@/lib/useSeries";
import { Chart } from "./Chart";
import { Flag } from "./CountryPanel";
import { Icon } from "./icons";
import { PlaceSearch } from "./TopBar";

function Shell({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <section role="dialog" aria-label={title}
      className={`glass absolute inset-x-2 top-16 bottom-3 z-20 flex flex-col rounded-xl md:inset-x-auto md:right-3 md:max-h-[calc(100dvh-5rem)] ${wide ? "md:bottom-auto md:w-140 md:max-w-[calc(100vw-360px)]" : "md:w-84"}`}>
      <header className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="text-base font-bold">{title}</h2>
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
    <Shell title={kind === "state" ? "US state rankings" : "World rankings"} onClose={onClose}>
      <MetricSelect value={metricId} onChange={onMetric} kind={kind} />
      <p className="py-2.5 text-xs text-mute">
        {series === undefined ? "Loading" : rows.length ? `${rows.length} places, ${metric.goodWhen === "low" ? "lowest" : "highest"} first, ${year} or the latest year before it` : `No figures for ${year}. Move the timeline to a later year.`}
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

const COLORS = ["#6aaeff", "#e9bd62", "#e07fa8", "#69d1a5"];
export function Compare({ places, chosen, onChosen, year, onClose }: { places: Country[]; chosen: Country[]; onChosen: (c: Country[]) => void; year: number; onClose: () => void }) {
  const [metricId, setMetricId] = useState("gdp-per-capita");
  // Measures without state figures stay out of the list once a state is being compared.
  const kind: Kind = chosen.some((c) => c.kind === "state") ? "state" : "country";
  const id = metricsFor(kind).some((m) => m.id === metricId) ? metricId : "gdp-per-capita";
  const metric = metricById(id)!;
  const series = useSeries(id);
  return (
    <Shell title="Compare" wide onClose={onClose}>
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
              lines={chosen.map((c, i) => ({ name: c.name, color: COLORS[i], points: (series.values[c.iso3] ?? []).filter(([y]) => y >= 1990 && y <= year) }))} />}
          </div>
          <CompareTable chosen={chosen} kind={kind} year={year} />
        </>
      )}
    </Shell>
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
function CompareRow({ id, chosen, year }: { id: string; chosen: Country[]; year: number }) {
  const metric = metricById(id)!;
  const series = useSeries(id);
  return (
    <tr className="border-t border-line">
      <th className="py-2 pr-3 text-left font-normal">{metric.label}</th>
      {chosen.map((c) => {
        const p = pointAt(series ?? undefined, c.iso3, year);
        return <td key={c.iso3} className="py-2 pl-3 text-right whitespace-nowrap tabular-nums">{p ? <><b className="font-semibold">{formatValue(p.value, metric.format)}</b> <span className="text-xs text-mute">{p.year}</span></> : <span className="text-mute">{series === undefined ? "" : "No data"}</span>}</td>;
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
          <li><a className={link} href="https://data.worldbank.org" target="_blank" rel="noreferrer">World Bank</a>: GDP, inflation and population (CC BY 4.0).</li>
          <li><a className={link} href="https://github.com/factbook/factbook.json" target="_blank" rel="noreferrer">CIA World Factbook</a>: growth, jobs, trade, budgets, society and history. It closed in February 2026.</li>
          <li><a className={link} href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a>: some city populations (CC BY 4.0).</li>
          <li><a className={link} href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">Natural Earth</a>: borders, which show who controls an area in practice.</li>
          <li>US states: Bureau of Economic Analysis (GDP), Census Bureau (people, income, work, language) and Bureau of Labor Statistics (unemployment). State histories were written for this app, so check them against the linked articles.</li>
          <li>Real estate: Bank for International Settlements (house prices by country), Federal Housing Finance Agency (house prices by state), Realtor.com® Economic Research (US listings, through FRED), Eurostat and the Census Bureau (home ownership) and the European Central Bank (mortgage rates).</li>
          <li>NASA: Earth pictures.</li>
        </ul>
        <label className="flex cursor-pointer items-center justify-between border-t border-line pt-3">Color-blind safe maps
          <input type="checkbox" checked={palette === "colorblind"} onChange={(e) => onPalette(e.target.checked ? "colorblind" : "classic")} className="size-4 accent-signal" /></label>
        <label className="flex cursor-pointer items-center justify-between">Turn slowly when idle
          <input type="checkbox" checked={spin} onChange={(e) => onSpin(e.target.checked)} className="size-4 accent-signal" /></label>
      </div>
    </Shell>
  );
}
