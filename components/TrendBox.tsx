"use client";

import { useRef, useState } from "react";
import type { Country } from "@/lib/countries";
import { marketOf } from "@/lib/trade";
import { BANDS, loadTrend, TREND_SOURCE, trendBand, trendColors, trendMonth, type Trend, type TrendKind } from "@/lib/trend";
import { LAST_YEAR, pointAt, priceOf } from "@/lib/metrics";
import { useCountryData } from "@/lib/useCountryData";
import { useSeries } from "@/lib/useSeries";

const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(1)}%`;

/** Bullish or bearish, worked out from saved prices, with TradingView's own rating on request. */
export function TrendBox({ place }: { place: Country }) {
  const { data } = useCountryData(place.iso3, loadTrend);
  const iso = place.kind === "state" ? "USA" : place.iso3;
  if (!data) return null;
  const market = marketOf(iso);
  return (
    <div className="border-b border-line px-4 pt-3 pb-3 text-[13.5px]">
      <h4 className="mb-1 font-semibold">Bull or bear, cheap or expensive</h4>
      <Row kind="stocks" label="Stocks" trend={data.stocks[iso]} symbol={market.fund?.symbol} name={market.fund?.ticker} />
      {market.code && <Row kind="currencies" label={`Currency (${market.code})`} trend={data.currencies[iso]} symbol={market.pair ?? undefined} name={`${market.code} in dollars`} />}
      <Price iso={iso} />
      <p className="mt-1.5 text-xs text-mute">Bullish means the price is above its own recent average, bearish means below. It describes the past and is not advice.</p>
    </div>
  );
}

const WORDS = { cheap: "Cheap", average: "Average", expensive: "Expensive" };
function Price({ iso }: { iso: string }) {
  const series = useSeries("pe");
  const p = pointAt(series ?? undefined, iso, LAST_YEAR);
  return (
    <div className="border-t border-line py-2">
      <div className="flex items-baseline justify-between gap-2"><span>Stock P/E ratio</span>{p ? <b>{p.value.toFixed(1)}, {WORDS[priceOf(series, LAST_YEAR)(p.value)].toLowerCase()}</b> : <span className="text-mute">{series === undefined ? "Loading" : series === null ? "It did not load" : "No data"}</span>}</div>
      {p && series && <p className="text-xs text-mute">The middle value among listed companies, {p.year}, against other countries. <a href={series.country.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{series.country.name}</a></p>}
    </div>
  );
}

function Row({ kind, label, trend, symbol, name }: { kind: TrendKind; label: string; trend?: Trend; symbol?: string; name?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [rated, setRated] = useState(false);
  const band = trend && trendBand(trend, kind);
  const source = TREND_SOURCE[kind](trend);
  return (
    <div className="border-t border-line py-2 first-of-type:border-t-0">
      <div className="flex items-baseline justify-between gap-2"><span>{label}</span>{trend && band != null ? <b className="flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: trendColors("classic")[band] }} />{BANDS[band]}</b> : <span className="text-mute">No data</span>}</div>
      {trend && <p className="text-xs text-mute tabular-nums">{pct(trend.off)} from its {kind === "stocks" ? "10-month" : "40-week"} average, {trendMonth(trend.at)}. <a href={source.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{source.name}</a></p>}
      {window.MacroExtras?.embeds && symbol && !rated && <button type="button" onClick={() => { setRated(true); if (host.current) window.MacroExtras?.rating(host.current, symbol); }} className="mt-1.5 min-h-9 rounded-lg bg-[#24406b] px-3 text-[13px] font-semibold hover:brightness-125">See TradingView&rsquo;s rating of {name}</button>}
      <div ref={host} />
    </div>
  );
}
