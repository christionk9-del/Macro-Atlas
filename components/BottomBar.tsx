"use client";

import type { Series } from "@/lib/adapters/types";
import type { Kind } from "@/lib/countries";
import { bandColors, formatStop, LAST_YEAR, metricsFor, NO_DATA, pointAt, PRICES, stopsFor, type Metric, type PaletteName, type Price } from "@/lib/metrics";
import { IS_STATIC } from "@/lib/paths";
import { BANDS, LIMITS, TREND_LAYERS, TREND_SOURCE, trendColors, trendLayer, trendMonth, type TrendFile } from "@/lib/trend";
import { Icon } from "./icons";
import type { Drawer } from "./TopBar";

export const FIRST_YEAR = 1990;

interface Props {
  layer: string;
  onLayer: (id: string) => void;
  kind: Kind;
  onKind: (k: Kind) => void;
  metric: Metric | null;
  series: Series | null | undefined;
  palette: PaletteName;
  year: number;
  onYear: (y: number) => void;
  playing: boolean;
  onPlay: () => void;
  drawer: Drawer;
  onDrawer: (d: Drawer) => void;
  agents: boolean;
  trend: TrendFile | null;
  /** The part of the P/E map to show, or null for all of it. */
  price: Price | null;
  onPrice: (p: Price | null) => void;
}

export function BottomBar({ layer, onLayer, kind, onKind, metric, series, palette, year, onYear, playing, onPlay, drawer, onDrawer, agents, trend, price, onPrice }: Props) {
  const bulls = trendLayer(layer);
  return (
    <div className={`pointer-events-none absolute inset-x-2 bottom-2 z-10 flex flex-col items-center gap-2 md:bottom-3 md:left-[338px] ${drawer === "compare" ? "max-xl:hidden md:right-[588px]" : drawer ? "md:right-[360px]" : "md:right-3"}`}>
      <div className="flex w-full max-w-150 flex-wrap items-end justify-between gap-2">
        <div role="group" aria-label="Show" className="glass pointer-events-auto flex shrink-0 rounded-lg p-0.5 text-xs font-medium">
          {([["country", "World"], ["state", "US states"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => onKind(k)} className="rounded-md px-3 py-1.5 text-mute hover:text-ink aria-pressed:bg-[#24406b] aria-pressed:text-ink">{label}</button>
          ))}
        </div>
        {([["trade", "Trade"], ["agents", "Ask"]] as const).filter(([id]) => id === "trade" || agents).map(([id, label]) => (
          <button key={id} type="button" onClick={() => onDrawer(id)} className="glass pointer-events-auto flex h-9 items-center rounded-lg px-3 text-xs font-medium md:hidden">{label}</button>
        ))}
        {!metric && !bulls && !IS_STATIC && <a href={kind === "state" ? "/us" : "/countries"} className="glass pointer-events-auto rounded-lg px-3 py-2 text-xs font-medium text-mute hover:text-ink"><span className="max-md:hidden">All </span><span className="max-md:capitalize">{kind === "state" ? "states" : "countries"}</span></a>}
        {bulls && <TrendLegend kind={bulls.kind} palette={palette} trend={trend} />}
        {metric && <Legend metric={metric} kind={kind} series={series} palette={palette} year={year} price={price} onPrice={onPrice} />}
      </div>
      <div className="@container w-full max-w-150">
      <div className="glass pointer-events-auto flex w-full items-center gap-3 rounded-xl px-3 py-2 @max-md:flex-wrap md:px-4">
        <label className="relative flex min-w-0 items-center gap-2.5 text-sm font-medium @max-md:flex-1">
          <Icon name="layers" className="size-5 text-gold" />
          <span className="sr-only">Map</span>
          <select value={layer} onChange={(e) => onLayer(e.target.value)} className="h-9 w-40 appearance-none truncate bg-transparent pr-6 @max-md:w-full">
            <option value="earth">Earth view</option>
            <option value="political">Political</option>
            {kind === "country" && TREND_LAYERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            {metricsFor(kind).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <Icon name="down" className="pointer-events-none absolute right-0 size-4 text-mute" />
        </label>
        <span className="h-8 w-px bg-line @max-md:hidden" />
        {bulls ? <p className="min-w-0 flex-1 text-[13px] text-mute @max-md:order-last @max-md:basis-full">The latest prices. This map has no past years.</p> : <>
        <button type="button" onClick={onPlay} aria-label={playing ? "Pause" : "Play through the years"} className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white/5 hover:bg-white/12">
          <Icon name={playing ? "pause" : "play"} className="size-4" solid={!playing} />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-3 @max-md:order-last @max-md:basis-full">
          <div className="min-w-0 flex-1">
            <input type="range" className="years block" min={FIRST_YEAR} max={LAST_YEAR} value={year} onChange={(e) => onYear(+e.target.value)} aria-label="Year"
              style={{ "--at": `${((year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * 100}%` } as React.CSSProperties} />
            <div className="relative h-3.5 text-[11px] text-mute tabular-nums" aria-hidden="true">
              {[1990, 2000, 2010, 2025].map((y) => <span key={y} className={`absolute ${y === 1990 ? "" : y === 2025 ? "right-0" : "-translate-x-1/2"}`} style={y === 2025 ? undefined : { left: `${((y - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * 100}%` }}>{y}</span>)}
            </div>
          </div>
          <output className="w-12 text-right text-lg font-bold text-gold tabular-nums">{year}</output>
        </div>
        </>}
      </div>
      </div>
    </div>
  );
}

function Legend({ metric, kind, series, palette, year, price, onPrice }: Pick<Props, "price" | "onPrice"> & { metric: Metric; kind: Kind; series: Series | null | undefined; palette: PaletteName; year: number }) {
  const stops = stopsFor(metric, kind);
  const shown = metric.id === "pe" && series ? Object.keys(series.values).flatMap((id) => pointAt(series, id, year)?.year ?? []) : [];
  let first = Infinity;
  if (series) for (const [id, s] of Object.entries(series.values)) if (id.startsWith("US-") === (kind === "state")) first = Math.min(first, s[0][0]);
  return (
    <div className="glass pointer-events-auto w-72 max-w-full min-w-0 rounded-lg px-3 pt-2 pb-1.5" aria-live="polite">
      {series === undefined ? <p className="text-xs text-mute">Loading {metric.label}</p>
        : series === null ? <p className="text-xs">{metric.label} did not load. Pick the map again to retry.</p>
          : year < first ? <p className="text-xs">{metric.label} starts in {first} here. Move the timeline forward.</p>
            : (
              <>
                <div className="flex h-2 gap-px overflow-hidden rounded-sm">{bandColors(metric, palette).map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</div>
                <div className="relative mt-0.5 h-3.5 text-[10.5px] text-mute tabular-nums">
                  {stops.map((s, i) => <span key={s} className="absolute -translate-x-1/2" style={{ left: `${((i + 1) / 7) * 100}%` }}>{formatStop(s, metric.format)}</span>)}
                </div>
                <p className="flex items-center gap-1.5 text-[10.5px] text-mute"><span className="size-2 rounded-xs" style={{ background: NO_DATA, outline: "1px solid #51607a" }} />No data</p>
                {metric.id === "pe" && (
                  <>
                    <div role="group" aria-label="Show stocks that are" className="mt-1.5 flex rounded-md bg-white/5 p-0.5 text-xs">
                      {[null, ...PRICES].map((p) => <button key={p} type="button" aria-pressed={price === p} onClick={() => onPrice(p)} className="min-h-8 flex-1 rounded text-mute capitalize hover:text-ink aria-pressed:bg-[#24406b] aria-pressed:font-semibold aria-pressed:text-ink">{p ?? "All"}</button>)}
                    </div>
                    <p className="mt-1 text-[10.5px] text-mute">Each is a third of the {shown.length} countries with figures. <a href={series.country.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">NYU Stern</a>, {Math.max(...shown)}. A low P/E is not a reason to buy.</p>
                  </>
                )}
              </>
            )}
    </div>
  );
}

function TrendLegend({ kind, palette, trend }: { kind: "stocks" | "currencies"; palette: PaletteName; trend: TrendFile | null }) {
  const [mild, strong] = LIMITS[kind];
  const newest = trend && Object.values(trend[kind]).map((t) => t.at).sort().at(-1);
  const source = TREND_SOURCE[kind]();
  return (
    <div className="glass pointer-events-auto w-80 max-w-full min-w-0 rounded-lg px-3 pt-2 pb-1.5 text-[10.5px] text-mute" aria-live="polite">
      <div className="flex h-2 gap-px overflow-hidden rounded-sm">{trendColors(palette).map((c) => <span key={c} className="flex-1" style={{ background: c }} />)}</div>
      <div className="mt-0.5 flex justify-between"><span>{BANDS[0]}</span><span>{BANDS[2]}</span><span>{BANDS[4]}</span></div>
      <p>{kind === "stocks" ? "Share prices against their 10-month average" : "Currencies in dollars against their 40-week average"}: past {mild}% is bullish or bearish, past {strong}% strongly. {newest && `${trendMonth(newest)}, `}<a href={source.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{source.name}</a>. Dark: No data. Not advice.</p>
    </div>
  );
}
