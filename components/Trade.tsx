"use client";

import { useEffect, useRef, useState } from "react";
import type { Country } from "@/lib/countries";
import type { PaletteName } from "@/lib/metrics";
import { clean, gainOf, LONG, marketOf, MAX_LEGS, moveOf, SHORT, START_AMOUNT, type Leg } from "@/lib/trade";
import { loadTrend, trendMonth, type TrendFile } from "@/lib/trend";
import { Flag } from "./CountryPanel";
import { CompareRow, Shell } from "./Drawers";
import { Icon } from "./icons";
import { PlaceSearch } from "./TopBar";

const usd = (v: number) => `${v < 0 ? "\u2212" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;
const signed = (v: number) => `${v > 0 ? "+" : ""}${usd(v)}`;
const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(1)}%`;
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const FACTS = ["pe", "gdp-growth", "inflation", "unemployment", "rule-of-law"];

export function Trade({ places, legs, onLegs, onTap, year, palette, onAsk, onClose }: {
  places: Country[]; legs: Leg[]; onLegs: (l: Leg[]) => void; onTap: (c: Country) => void; year: number; palette: PaletteName; onAsk?: () => void; onClose: () => void;
}) {
  const [trend, setTrend] = useState<TrendFile | null>(null);
  const [chart, setChart] = useState(false);
  useEffect(() => { loadTrend().then(setTrend, () => {}); }, []);
  const held = legs.flatMap((leg) => { const place = places.find((p) => p.iso3 === leg.iso); return place ? [{ leg, place, market: marketOf(leg.iso) }] : []; });
  const change = (iso: string, part: Partial<Leg>) => onLegs(legs.map((l) => (l.iso === iso ? { ...l, ...part } : l)));
  const sum = (side: Leg["side"]) => legs.filter((l) => l.side === side).reduce((s, l) => s + l.amount, 0);
  const [long, short] = [sum("long"), sum("short")];
  const known = legs.flatMap((leg) => { const move = moveOf(trend, leg); return move ? [{ leg, move }] : []; });
  const missing = held.filter(({ leg }) => !moveOf(trend, leg)).map(({ place }) => place.name);
  const says = (side: Leg["side"]) => list(held.filter(({ leg }) => leg.side === side && leg.amount > 0).map(({ leg, place, market }) => (leg.kind === "stocks" ? `${place.name}\u2019s stocks` : `the ${market.code}`)));
  const symbols = held.flatMap(({ leg, market }) => (leg.kind === "stocks" ? market.fund?.symbol : market.pair) ?? []);
  const pill = "min-h-9 flex-1 rounded-md px-2 text-[13px] text-mute hover:text-ink aria-pressed:font-semibold aria-pressed:text-ink";

  return (
    <Shell title="Build a trade" half onClose={onClose}>
      <p className="mb-3 text-[13px] text-mute">Practice only. Nothing is bought or sold, and this is not investment advice.</p>
      {legs.length < MAX_LEGS && <PlaceSearch places={places.filter((p) => !legs.some((l) => l.iso === p.iso3))} onPick={onTap} placeholder="Add a country" />}
      <p className="mt-2 text-[13px]">Tap a country on the globe to buy it. Tap again to sell it short, and once more to remove it.</p>

      <ul className="mt-3 space-y-2">
        {held.map(({ leg, place, market }) => {
          const move = moveOf(trend, leg);
          return (
            <li key={leg.iso} className="rounded-lg border border-line bg-card/80 p-2.5" style={{ borderLeft: `4px solid ${(leg.side === "long" ? LONG : SHORT)[palette]}` }}>
              <div className="flex items-center gap-2">
                <Flag country={place} className="h-4 w-6" /><b className="min-w-0 flex-1 truncate text-sm">{place.name}</b>
                <button type="button" onClick={() => onLegs(legs.filter((l) => l !== leg))} aria-label={`Remove ${place.name}`} className="grid size-9 place-items-center rounded text-mute hover:text-ink"><Icon name="close" className="size-4" /></button>
              </div>
              <div className="flex gap-2">
                <div role="group" aria-label={`Direction for ${place.name}`} className="flex flex-1 rounded-lg bg-white/5 p-0.5">
                  {([["long", "Buy"], ["short", "Sell short"]] as const).map(([side, label]) => (
                    <button key={side} type="button" aria-pressed={leg.side === side} onClick={() => change(leg.iso, { side })} className={pill} style={leg.side === side ? { background: `${(side === "long" ? LONG : SHORT)[palette]}55` } : undefined}>{label}</button>
                  ))}
                </div>
                <label className="relative w-28 shrink-0"><span className="sr-only">Dollars in {place.name}</span><span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-mute">$</span>
                  <input inputMode="numeric" value={leg.amount || ""} placeholder="0" onChange={(e) => change(leg.iso, { amount: clean(+e.target.value.replace(/\D/g, "")) })}
                    className="h-10 w-full rounded-lg border border-line bg-card pl-6 text-base tabular-nums outline-none focus:border-signal md:text-sm" /></label>
              </div>
              <div role="group" aria-label={`What to trade for ${place.name}`} className="mt-2 flex rounded-lg bg-white/5 p-0.5">
                {market.fund && <button type="button" aria-pressed={leg.kind === "stocks"} onClick={() => change(leg.iso, { kind: "stocks" })} className={`${pill} aria-pressed:bg-[#24406b]`}>Stocks ({market.fund.ticker})</button>}
                {market.code && <button type="button" aria-pressed={leg.kind === "currency"} onClick={() => change(leg.iso, { kind: "currency" })} className={`${pill} aria-pressed:bg-[#24406b]`}>Currency ({market.code})</button>}
              </div>
              <p className="mt-2 text-xs text-mute tabular-nums">{move ? <>{leg.kind === "stocks" ? "Share index" : `${market.code} against the dollar`} over the past year: <b className="text-ink">{pct(move.year)}</b>, to {trendMonth(move.at)}</> : trend ? "Past year: No data" : "Loading"}</p>
            </li>
          );
        })}
      </ul>

      {held.length > 0 && (
        <>
          <div className="mt-4 border-t border-line pt-3 text-[13.5px]">
            <h3 className="mb-1 font-semibold">What you are betting on</h3>
            <p>{[says("long") && `You gain if ${says("long")} rise`, says("short") && `${says("long") ? "you" : "You"} gain if ${says("short")} fall`].filter(Boolean).join(", and ") || "Type an amount to see it"}.{says("short") && " A short position can lose more than you put in."}</p>
            <dl className="mt-2 tabular-nums">
              {([["Bought", usd(long)], ["Sold short", usd(short)], ["Net", long === short ? "$0, balanced" : `${usd(Math.abs(long - short))} ${long > short ? "long" : "short"}`]]).map(([k, v]) => <div key={k} className="flex justify-between border-t border-line py-1.5"><dt>{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>
          </div>
          <div className="mt-3 border-t border-line pt-3 text-[13.5px]">
            <h3 className="mb-1 font-semibold">If you had opened it a year ago</h3>
            {known.length ? (
              <>
                <p className="text-[24px] leading-tight font-bold tabular-nums">{signed(known.reduce((s, k) => s + gainOf(k.leg, k.move), 0))}</p>
                <ul className="mt-1 tabular-nums">{known.map(({ leg, move }) => <li key={leg.iso} className="flex justify-between text-[13px]"><span>{places.find((p) => p.iso3 === leg.iso)?.name}</span><span>{signed(gainOf(leg, move))}</span></li>)}</ul>
                {missing.length > 0 && <p className="mt-1 text-[13px]">Left out, no data: {list(missing)}.</p>}
                <p className="mt-2 text-xs text-mute">
                  Amount times the year&rsquo;s change, before costs and dividends.
                  {known.some((k) => k.leg.kind === "stocks") && <> Stocks use each country&rsquo;s share price index in its own currency (<a className="underline underline-offset-2" href="https://fred.stlouisfed.org/series/SPASTT01USM661N" target="_blank" rel="noreferrer">OECD, through FRED</a>), so the fund itself will differ.</>}
                  {known.some((k) => k.leg.kind === "currency") && <> Currencies use <a className="underline underline-offset-2" href="https://github.com/fawazahmed0/exchange-api" target="_blank" rel="noreferrer">open exchange rates</a> from {trendMonth(trend!.from)}.</>}
                  {" "}The past does not tell you what comes next.
                </p>
              </>
            ) : <p className="text-mute">{trend ? "No data" : "Loading"}</p>}
          </div>
          {window.MacroExtras?.embeds && symbols.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              {chart ? <TradingViewChart key={symbols.join()} symbols={symbols} /> : <button type="button" onClick={() => setChart(true)} className="min-h-11 w-full rounded-lg bg-[#24406b] text-sm font-semibold hover:brightness-125">Chart these on TradingView</button>}
            </div>
          )}
          <div className="mt-3 overflow-x-auto border-t border-line pt-1">
            <table className="w-full text-[13px]">
              <thead><tr className="text-mute"><th className="py-2 pr-3 text-left font-normal">Economy</th>{held.map(({ place }) => <th key={place.iso3} className="py-2 pl-3 text-right font-semibold text-ink">{place.name}</th>)}</tr></thead>
              <tbody>{FACTS.map((id) => <CompareRow key={id} id={id} chosen={held.map((h) => h.place)} year={year} sourced />)}</tbody>
            </table>
          </div>
          <div className="mt-3 flex gap-2">
            {onAsk && <button type="button" onClick={onAsk} className="min-h-11 flex-1 rounded-lg bg-[#24406b] text-sm font-semibold hover:brightness-125">Ask the trade coach</button>}
            <button type="button" onClick={() => onLegs([])} className="min-h-11 flex-1 rounded-lg border border-line text-sm hover:bg-white/10">Clear the trade</button>
          </div>
        </>
      )}
      {!held.length && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-[13.5px] font-semibold">Or start from an example</h3>
          <div className="space-y-2">
            {EXAMPLES.map(([label, ex]) => <button key={label} type="button" onClick={() => onLegs(ex.map(([iso, side, kind]) => ({ iso, side, kind, amount: START_AMOUNT })))} className="flex min-h-11 w-full items-center rounded-lg border border-line px-3 text-left text-[13.5px] hover:bg-white/10">{label}</button>)}
          </div>
          <p className="mt-2 text-xs text-mute">Examples show how a trade is built. They are not suggestions.</p>
        </div>
      )}
    </Shell>
  );
}

const EXAMPLES: [string, [string, Leg["side"], Leg["kind"]][]][] = [
  ["Pair: Japan\u2019s stocks against Germany\u2019s", [["JPN", "long", "stocks"], ["DEU", "short", "stocks"]]],
  ["Currency: the Mexican peso against the dollar", [["MEX", "long", "currency"]]],
  ["Region: India and Brazil against China", [["IND", "long", "stocks"], ["BRA", "long", "stocks"], ["CHN", "short", "stocks"]]],
];

function TradingViewChart({ symbols }: { symbols: string[] }) {
  const host = useRef<HTMLDivElement>(null);
  const key = symbols.join();
  useEffect(() => { if (host.current) window.MacroExtras?.chart(host.current, key.split(",")); }, [key]);
  return <><div ref={host} /><p className="text-xs text-mute">Percent change, TradingView. Prices may be delayed.</p></>;
}
