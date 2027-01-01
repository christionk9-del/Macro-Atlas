"use client";

import { useState } from "react";
import type { EconomyFacts, Fact, Series } from "@/lib/adapters/types";
import type { Country } from "@/lib/countries";
import { formatValue, LAST_YEAR, metricById, pointAt, sourceOf, type Metric } from "@/lib/metrics";
import { paths } from "@/lib/paths";
import { cite } from "@/lib/exportImage";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";
import { useSeries } from "@/lib/useSeries";
import { Chart } from "./Chart";
import { Icon } from "./icons";

const SUBS = [
  { id: "overview", label: "Overview", metrics: ["gdp", "gdp-per-capita", "gdp-growth", "unemployment"] },
  { id: "prices", label: "Prices", metrics: ["inflation", "policy-rate"] },
  { id: "labor", label: "Labor", metrics: ["unemployment"] },
  { id: "trade", label: "Trade", metrics: ["trade-balance"] },
  { id: "government", label: "Government", metrics: ["government-debt"] },
] as const;
type SubId = (typeof SUBS)[number]["id"];
const RANGES = [["5Y", 5], ["15Y", 15], ["All", 200]] as const;
const SOURCE = { cia: "CIA", calculated: "Calculated", bea: "BEA", census: "Census Bureau", bls: "BLS", iso: "ISO 4217" };

const loadFacts = async (id: string) => ((await getJson(paths.economy)) as Record<string, EconomyFacts>)[id] ?? null;

export function EconomicsSection({ place, peers, year }: { place: Country; peers: Country[]; year: number }) {
  const [sub, setSub] = useState<SubId>("overview");
  const [range, setRange] = useState(15);
  const [picked, setPicked] = useState<string | null>(null);
  const { data: facts } = useCountryData(place.iso3, loadFacts);

  // States have no separate price, trade or budget figures here, so those topics are not offered.
  const subs = place.kind === "state" ? SUBS.filter((s) => s.id === "overview" || s.id === "labor") : SUBS;
  const metrics = SUBS.find((s) => s.id === sub)!.metrics.map((id) => metricById(id)!)
    .filter((m) => place.kind === "country" || m.stateStops);
  const main = metrics.find((m) => m.id === picked) ?? metrics[0];
  return (
    <div className="px-4 pb-4">
      <div className="flex items-center justify-between gap-2 py-2.5">
        <label className="relative flex items-center">
          <span className="sr-only">Topic</span>
          <select value={sub} onChange={(e) => { setSub(e.target.value as SubId); setPicked(null); }}
            className="appearance-none rounded-md bg-transparent py-1 pr-7 text-sm font-medium">
            {subs.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <Icon name="down" className="pointer-events-none absolute right-1 size-4 text-mute" />
        </label>
        {main && (
          <div role="group" aria-label="Years shown" className="flex gap-0.5">
            {RANGES.map(([label, n]) => (
              <button key={label} type="button" aria-pressed={range === n} onClick={() => setRange(n)}
                className="rounded-md px-2 py-1 text-xs text-mute hover:text-ink aria-pressed:bg-[#24406b] aria-pressed:font-semibold aria-pressed:text-ink">{label}</button>
            ))}
          </div>
        )}
      </div>
      {main ? <Headline key={main.id} metric={main} place={place} peers={peers} year={year} range={range} />
        : !facts?.[sub].length && <p className="text-[13px] text-mute">No data</p>}
      <div className={main ? "mt-3" : ""}>
        {metrics.filter((m) => m !== main).map((m) => <MetricRow key={m.id} metric={m} place={place} year={year} onPick={() => setPicked(m.id)} />)}
        {/* The debt chart above holds the CIA's figure where nothing newer exists. */}
        {facts?.[sub].filter((f) => !f.l.startsWith("Public debt")).map((f) => <FactRow key={f.l} fact={f} />)}
      </div>
    </div>
  );
}

const dayName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
function rankOf(series: Series, metric: Metric, place: Country, peers: Country[], year: number) {
  const mine = pointAt(series, place.iso3, year);
  if (!mine) return null;
  let above = 0;
  let of = 0;
  for (const p of peers) {
    const v = pointAt(series, p.iso3, year);
    if (!v) continue;
    of++;
    if (metric.goodWhen === "low" ? v.value < mine.value : v.value > mine.value) above++;
  }
  return { rank: above + 1, of };
}

function Headline({ metric, place, peers, year, range }: { metric: Metric; place: Country; peers: Country[]; year: number; range: number }) {
  const [dragged, setDragged] = useState<number | null>(null);
  const series = useSeries(metric.id);
  if (series === undefined) return <p className="h-40 text-[13px] text-mute">Loading</p>;
  if (series === null) return <p className="text-[13px] text-mute">These figures did not load.</p>;
  const at = dragged ?? year;
  const point = pointAt(series, place.iso3, at);
  const shown = (series.values[place.iso3] ?? []).filter(([y]) => (y <= year || (series.latest && year >= LAST_YEAR)) && y >= year - range);
  const source = sourceOf(series, place.iso3);
  const rank = rankOf(series, metric, place, peers, at);
  return (
    <>
      <div className="flex justify-between text-[13px] text-mute">
        <span>{metric.label}{metric.id === "gdp" && " (nominal)"}</span>
        <span className={`tabular-nums ${dragged != null ? "font-bold text-ink" : ""}`}>{point?.year ?? at}</span>
      </div>
      <div className="mt-0.5 mb-3 flex items-center justify-between gap-2">
        <p className={`tabular-nums ${point ? "text-[26px] leading-tight font-bold tracking-tight" : "text-mute"}`}>{point ? formatValue(point.value, metric.format) : "No data"}</p>
        {rank && point && (
          <span className="shrink-0 rounded-md bg-gold/12 px-2 py-1 text-xs font-medium text-gold" title={`Out of ${rank.of}`}>
            {metric.goodWhen === "low" ? `#${rank.rank} lowest` : `#${rank.rank} ${place.kind === "state" ? "in the US" : "globally"}`}
          </span>
        )}
      </div>
      {shown.length > 1 && <Chart lines={[{ name: place.name, color: "#6aaeff", points: shown }]} format={(v) => formatValue(v, metric.format)} height={110} onScrub={setDragged}
        save={source && { title: `${place.name}: ${metric.label}`, sources: [cite(source.name, shown.map((p) => p[0]))] }} />}
      {source && (
        <p className="mt-1.5 text-xs text-mute">
          <a href={source.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{source.name}</a>
          {series.dates?.[place.iso3] && point && point.year === shown.at(-1)?.[0] && ` · Rate on ${dayName(series.dates[place.iso3])}`}
          {series.saved && ` · Saved ${series.saved}`}
        </p>
      )}
    </>
  );
}

const row = "flex items-center justify-between gap-3 border-t border-line py-2.5 text-[13px]";
function MetricRow({ metric, place, year, onPick }: { metric: Metric; place: Country; year: number; onPick: () => void }) {
  const series = useSeries(metric.id);
  const point = pointAt(series ?? undefined, place.iso3, year);
  return (
    <div className={row}>
      <span>{metric.label} {point && <span className="ml-1 text-mute tabular-nums">{point.year}</span>}</span>
      <span className="flex items-center gap-2">
        {point ? <b className="text-sm font-semibold tabular-nums">{formatValue(point.value, metric.format)}</b> : <span className="text-mute">{series === undefined ? "" : "No data"}</span>}
        <button type="button" onClick={onPick} aria-label={`Chart ${metric.label}`} className="-m-1.5 rounded p-1.5 text-mute hover:text-signal"><Icon name="chart" className="size-4" /></button>
      </span>
    </div>
  );
}
function FactRow({ fact }: { fact: Fact }) {
  const long = fact.t.length > 24;
  const note = <span className="text-xs text-mute tabular-nums">{SOURCE[fact.s]}{fact.y ? `, ${fact.y}` : ""}</span>;
  if (long) return <div className="border-t border-line py-2.5 text-[13px]"><p>{fact.l}</p><p className="my-0.5 leading-snug text-ink/80">{fact.t}</p>{note}</div>;
  return <div className={row}><span>{fact.l}<br />{note}</span><b className="shrink-0 text-right text-sm font-semibold tabular-nums">{fact.t}</b></div>;
}
