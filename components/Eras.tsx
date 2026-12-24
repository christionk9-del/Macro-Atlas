"use client";

import { useMemo, useState } from "react";
import type { Country } from "@/lib/countries";
import { formatValue, metricById, METRICS } from "@/lib/metrics";
import { paths } from "@/lib/paths";
import type { EraSide, EraState } from "@/lib/questions";
import { getJson, useCountryData } from "@/lib/useCountryData";
import { useSeries } from "@/lib/useSeries";
import { Chart } from "./Chart";
import { Flag } from "./CountryPanel";
import { Icon } from "./icons";
import { PlaceSearch } from "./TopBar";

type Points = [number, number][];
interface Housing { countries: Record<string, { real?: Points; nominal?: Points; at?: string }>; states: Record<string, { index: Points; at: string }> }
const loadHousing = () => getJson(paths.housing) as Promise<Housing>;

export const ERA_COLORS = ["#e9bd62", "#6aaeff"];
const SPANS = [10, 15, 18, 20, 25, 32, 40];
const [FIRST, LAST] = [1950, 2025];
// Sizes and price levels are shown as change since the start. Rates are shown as they are.
const LEVELS = new Set(["house-real", "house-nominal", "gdp", "gdp-per-capita", "population"]);
const MEASURES: [string, string][] = [
  ["house-real", "House prices, after inflation"], ["house-nominal", "House prices, before inflation"],
  ...METRICS.filter((m) => !["house-prices", "violent-crime", "property-crime", "gdp-growth", "unemployment", "trade-balance"].includes(m.id)).map((m): [string, string] => [m.id, m.label]),
];
const signed = (v: number) => `${v > 0 ? "+" : ""}${formatValue(v, "percent")}`;
const years = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

interface Line { label: string; side: EraSide; points: Points; missing: string | null }

/** One side's figures, with the bottom axis counted in years since its start. */
function lineOf(side: EraSide, all: Points | undefined, level: boolean, span: number, label: string, realState: boolean): Line {
  const line: Line = { label, side, points: [], missing: null };
  if (!all?.length) return { ...line, missing: `No data for ${side.place.name}.${realState ? " State house prices are only available before inflation." : ""}` };
  const first = all.find(([y]) => y === side.start);
  if (level && !first) return { ...line, missing: `No figure for ${side.place.name} in ${side.start}. Its data runs from ${all[0][0]} to ${all.at(-1)![0]}.` };
  line.points = all.filter(([y]) => y >= side.start && y <= side.start + span).map(([y, v]) => [y - side.start, level ? (v / first![1] - 1) * 100 : v]);
  return line.points.length ? line : { ...line, missing: `No figures for ${side.place.name} from ${side.start}.` };
}

/** Plain sentences worked out from the two lines: the peak, and what came after it at the same distance. */
function readings(lines: Line[], level: boolean, format: (v: number) => string): string[] {
  const facts = lines.filter((l) => l.points.length > 1).map((l) => {
    const peak = l.points.reduce((a, b) => (b[1] > a[1] ? b : a));
    const last = l.points.at(-1)!;
    const fell = level ? 1 - (100 + last[1]) / (100 + peak[1]) > 0.02 : last[1] < peak[1];
    return { l, peak, last, turned: peak[0] > l.points[0][0] && peak[0] < last[0] && fell };
  });
  const after = facts.length === 2 && facts.every((f) => f.turned) ? Math.min(...facts.map((f) => f.last[0] - f.peak[0])) : null;
  return facts.map(({ l, peak, last, turned }) => {
    const year = (x: number) => l.side.start + x;
    const place = l.side.place.name;
    const who = `${place} from ${l.side.start}`;
    if (!turned) return level ? `${who}: ${format(last[1])} by ${year(last[0])}.` : `${who}: ${format(l.points[0][1])} at the start, ${format(last[1])} by ${year(last[0])}.`;
    const later = (after != null && l.points.find(([x]) => x === peak[0] + after)) || last;
    const n = later[0] - peak[0];
    return level
      ? `${who}: peaked in ${year(peak[0])}, after ${years(peak[0])}. ${years(n)} later it was ${formatValue((1 - (100 + later[1]) / (100 + peak[1])) * 100, "percent")} lower.`
      : `${who}: peaked at ${format(peak[1])} in ${year(peak[0])}. ${years(n)} later it was ${format(later[1])}.`;
  });
}

export function Eras({ places, value, onChange }: { places: Country[]; value: EraState; onChange: (e: EraState) => void }) {
  const { measure, span, sides } = value;
  const house = measure.startsWith("house-");
  const housing = useCountryData("all", loadHousing);
  const series = useSeries(house ? null : measure);
  const [at, setAt] = useState<number | null>(null);
  const level = LEVELS.has(measure);
  const metric = metricById(measure);
  const format = (v: number) => (level ? signed(v) : formatValue(v, metric?.format ?? "percent"));
  const ready = house ? housing.data : series;
  const failed = house ? housing.failed : series === null;

  const lines = useMemo(() => sides.map((side) => {
    const { iso3, kind, name } = side.place;
    const h = housing.data;
    const all = !house ? series?.values[iso3]
      : kind === "state" ? (measure === "house-nominal" ? h?.states[iso3]?.index : undefined)
        : h?.countries[iso3]?.[measure === "house-real" ? "real" : "nominal"];
    return lineOf(side, all, level, span, `${name} from ${side.start}`, kind === "state" && measure === "house-real");
  }), [sides, housing.data, series, house, measure, level, span]);

  const update = (i: number, change: Partial<EraSide>) => onChange({ ...value, sides: sides.map((s, j) => (i === j ? { ...s, ...change } : s)) as [EraSide, EraSide] });
  const shown = at ?? Math.min(...lines.map((l) => l.points.at(-1)?.[0] ?? span));
  const select = "h-9 w-full appearance-none rounded-lg border border-line bg-card px-3 text-sm font-medium";
  const kinds = new Set(sides.map((s) => s.place.kind));
  // House prices are quarterly, so say which quarter a line that runs to the present stops at.
  const latest = house ? lines.flatMap((l) => {
    const at = housing.data?.[l.side.place.kind === "state" ? "states" : "countries"][l.side.place.iso3]?.at;
    const end = l.points.at(-1);
    return at && end && at.endsWith(String(l.side.start + end[0])) ? [`${l.side.place.name}, ${at}`] : [];
  }).join("; ") : null;
  const sources = house
    ? [kinds.has("country") && { name: "Bank for International Settlements", url: "https://data.bis.org/topics/RPP" }, kinds.has("state") && { name: "FHFA House Price Index", url: "https://www.fhfa.gov/data/hpi" }]
    : [kinds.has("country") && series?.country, kinds.has("state") && series?.state];

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {sides.map((s, i) => <Side key={i} side={s} color={ERA_COLORS[i]} places={places} onChange={(c) => update(i, c)} />)}
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
        <label className="relative block"><span className="sr-only">Measure</span>
          <select value={measure} onChange={(e) => onChange({ ...value, measure: e.target.value })} className={select}>{MEASURES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          <Icon name="down" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-mute" />
        </label>
        <label className="relative block"><span className="sr-only">Years shown</span>
          <select value={span} onChange={(e) => onChange({ ...value, span: +e.target.value })} className={`${select} pr-8`}>{SPANS.map((n) => <option key={n} value={n}>{n} years</option>)}</select>
          <Icon name="down" className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-mute" />
        </label>
      </div>

      {failed ? <p className="mt-4 text-[13px]">These figures did not load.{house && <> <button type="button" className="underline" onClick={housing.retry}>Try again</button></>}</p>
        : !ready ? <p className="mt-4 h-52 text-[13px] text-mute">Loading</p> : (
          <div className="mt-4">
            <p className="mb-2 text-[13px] text-mute">{level ? "Change since the start" : metric?.label}, {shown === 0 ? "at the start" : `after ${years(shown)}`}</p>
            <div className="mb-3 grid grid-cols-2 gap-3">
              {lines.map((l, i) => {
                const p = l.points.find(([x]) => x === shown);
                return (
                  <div key={i}>
                    <p className="flex items-center gap-1.5 text-xs text-mute"><i className="size-2 rounded-full" style={{ background: ERA_COLORS[i] }} />{l.side.place.name}, {l.side.start + shown}</p>
                    <p className={`tabular-nums ${p ? "text-xl font-bold" : "text-sm text-mute"}`}>{p ? format(p[1]) : !l.missing && l.side.start + shown > LAST ? "Not yet" : "No data"}</p>
                  </div>
                );
              })}
            </div>
            <Chart lines={lines.map((l, i) => ({ name: l.label, color: ERA_COLORS[i], points: l.points }))} format={format} height={170} onScrub={setAt} xLabel={(x) => (x === 0 ? "Start" : `Year ${x}`)} />
            {lines.map((l, i) => l.missing && <p key={i} className="mt-2 text-[13px]">{l.missing}</p>)}
            {lines.some((l) => l.points.length > 1) && (
              <div className="mt-4 rounded-lg border border-line bg-card/70 px-3 py-2.5 text-[13.5px] leading-snug">
                <h3 className="mb-1 font-semibold">What the numbers say</h3>
                {readings(lines, level, format).map((t) => <p key={t} className="mt-1">{t}</p>)}
              </div>
            )}
            <p className="mt-2.5 text-xs text-mute">
              Source: {sources.filter((s) => !!s).map((s, i) => <span key={s.name}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{s.name}</a></span>)}.
              {latest && ` Latest: ${latest}.`} Two lines that look alike can still part ways. For learning, not investment advice.
            </p>
          </div>
        )}
    </>
  );
}

function Side({ side, color, places, onChange }: { side: EraSide; color: string; places: Country[]; onChange: (c: Partial<EraSide>) => void }) {
  const [picking, setPicking] = useState(false);
  const step = "grid size-9 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30";
  const move = (by: number) => onChange({ start: Math.min(LAST, Math.max(FIRST, side.start + by)) });
  return (
    <div className="rounded-lg border border-line bg-card p-2" style={{ borderTopColor: color, borderTopWidth: 2 }}>
      {picking ? <PlaceSearch places={places} onPick={(place) => { onChange({ place }); setPicking(false); }} placeholder="Pick a place" /> : (
        <button type="button" onClick={() => setPicking(true)} aria-label={`Change ${side.place.name}`} className="flex h-9 w-full items-center gap-2 rounded-md px-1.5 text-left text-sm font-semibold hover:bg-white/10">
          <Flag country={side.place} className="h-4 w-6" /><span className="min-w-0 flex-1 truncate">{side.place.name}</span><Icon name="down" className="size-4 text-mute" />
        </button>
      )}
      <div className="mt-1 flex items-center justify-between text-[13px] text-mute">
        <span className="pl-1.5 max-sm:sr-only">Starting</span>
        <span className="flex items-center max-sm:w-full max-sm:justify-between">
          <button type="button" className={step} onClick={() => move(-1)} disabled={side.start <= FIRST} aria-label={`Start ${side.place.name} a year earlier`}><Icon name="minus" className="size-4" /></button>
          <b className="w-10 text-center text-ink tabular-nums">{side.start}</b>
          <button type="button" className={step} onClick={() => move(1)} disabled={side.start >= LAST} aria-label={`Start ${side.place.name} a year later`}><Icon name="plus" className="size-4" /></button>
        </span>
      </div>
    </div>
  );
}
