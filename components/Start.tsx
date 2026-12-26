"use client";

import { useEffect, useState } from "react";
import type { Headline } from "@/lib/extras";
import type { StartTrend } from "@/lib/marketSums";
import { formatValue } from "@/lib/metrics";
import { paths } from "@/lib/paths";
import { QUESTIONS, type Question } from "@/lib/questions";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";
import { Icon } from "./icons";

export type Trend = StartTrend;
interface StartFile { news: { saved: string; items: Headline[]; /** Straight from official feeds. */ official?: boolean }; trends: Trend[] }
const load = () => getJson(paths.start) as Promise<StartFile>;
const signed = (v: number) => `${v > 0 ? "+" : ""}${formatValue(v, "percent")}`;
const tone = (v: number) => (v < 0 ? "text-[#ff8b84]" : "text-[#5fd39a]");

/** The opening screen over the globe: questions to start from, then news, then what is moving. */
export function Start({ onAsk, onTrend, trends }: { onAsk: (q: Question) => void; onTrend: (t: Trend) => void; trends: boolean }) {
  const { data } = useCountryData("start", load);
  return (
    <>
      <div className="pointer-events-none absolute inset-x-2 top-16 z-15 flex flex-col gap-2 md:top-[72px] md:right-3 md:left-[334px]">
        <nav aria-label="Questions to start with" className="no-bar pointer-events-auto flex gap-2 overflow-x-auto max-md:-mx-2 max-md:px-2">
          {QUESTIONS.map((q) => (
            <button key={q.id} type="button" onClick={() => onAsk(q)} className="glass flex h-11 shrink-0 items-center rounded-full px-4 text-[13.5px] font-semibold whitespace-nowrap hover:border-gold/60 hover:text-gold md:h-10">{q.ask}</button>
          ))}
        </nav>
        {data && <News saved={data.news} />}
        {trends && data && (
          <ul aria-label="Trends" className="no-bar pointer-events-auto -mx-2 flex gap-2 overflow-x-auto px-2 md:hidden">
            {data.trends.map((t) => (
              <li key={t.label} className="shrink-0">
                <button type="button" onClick={() => onTrend(t)} aria-label={`${t.label}, ${t.note}: ${signed(t.change)} in a year`} className="glass flex h-11 items-center gap-2 rounded-lg px-3 text-[13px]">
                  <span>{t.label}</span><b className={`tabular-nums ${tone(t.change)}`}>{signed(t.change)}</b>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {trends && data && (
        <section aria-label="Trends" className="glass absolute top-[72px] left-3 z-10 flex max-h-[calc(100dvh-86px)] w-[310px] flex-col overflow-y-auto rounded-xl py-3 max-md:hidden">
          <h2 className="px-4 text-base font-bold">Trends</h2>
          <p className="mb-1 px-4 text-xs text-mute">Change over the past year</p>
          <ul>
            {data.trends.map((t) => (
              <li key={t.label} className="border-t border-line first:border-t-0">
                <button type="button" onClick={() => onTrend(t)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5">
                  <span className="min-w-0 flex-1"><b className="block text-sm font-semibold">{t.label}</b><span className="block text-xs text-mute">{t.note === "Price" ? "" : `${t.note}. `}{t.at}</span></span>
                  <Spark line={t.line} up={t.change >= 0} />
                  <b className={`w-14 shrink-0 text-right text-sm tabular-nums ${tone(t.change)}`}>{signed(t.change)}</b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Spark({ line, up }: { line: number[]; up: boolean }) {
  const d = line.map((v, i) => `${i ? "L" : "M"}${((i / (line.length - 1)) * 48).toFixed(1)} ${(20 - v * 0.18).toFixed(1)}`).join("");
  return <svg viewBox="0 0 48 22" className="h-5.5 w-12 shrink-0" aria-hidden="true"><path d={d} fill="none" stroke={up ? "#5fd39a" : "#ff8b84"} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

function News({ saved }: { saved: StartFile["news"] }) {
  const [live, setLive] = useState<Headline[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const goLive = async (quiet = false) => {
    const get = window.MacroExtras?.headlines;
    if (!get) return;
    setBusy(true);
    setProblem(null);
    try {
      const items = await get();
      if (items.length) { setLive(items); setI(0); } else if (!quiet) setProblem("No new market headlines in the past two days.");
    } catch (e) { if (!quiet) setProblem((e as Error).message); }
    setBusy(false);
  };
  // Someone who already turned live data on gets live headlines straight away.
  useEffect(() => { if (window.MacroExtras?.live()) void goLive(true); }, []);

  const items = live ?? saved.items;
  const item = items[Math.min(i, items.length - 1)];
  if (!item) return null;
  const when = (s: string) => (s.length > 10
    ? new Date(s).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : new Date(`${s}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }));
  // Saved headlines are only called breaking while they are fresh.
  const fresh = live || !saved.official && Date.now() - +new Date(`${saved.saved}T00:00:00`) < 2 * 864e5;
  const title = (n: Headline, cls: string) => (n.url
    ? <a href={n.url} target="_blank" rel="noreferrer" className={`hover:underline ${cls}`}>{n.title}</a> : <span className={cls}>{n.title}</span>);
  return (
    <section aria-label="News" className="glass pointer-events-auto rounded-lg text-[13.5px]">
      <div className="flex min-h-11 items-center gap-3 py-1.5 pr-1 pl-3 md:min-h-10 md:py-0">
        <h2 className="flex shrink-0 items-center gap-1.5 text-xs font-bold text-gold max-md:hidden"><i className={`size-2 rounded-full ${fresh ? "bg-[#ff5d55]" : "bg-gold"}`} /><span className="max-md:hidden">{live ? "Live news" : fresh ? "Breaking news" : "Headlines"}</span></h2>
        <p className="min-w-0 flex-1 leading-snug max-md:line-clamp-3 md:truncate" aria-live="polite"><span className="block text-[11px] font-bold text-gold md:hidden">{live ? "Live news" : fresh ? "Breaking news" : "Headlines"}</span>{title(item, "font-medium")}<span className="text-xs text-mute max-md:hidden">{"  "}{item.source}, {when(item.at)}</span></p>
        <button type="button" onClick={() => setI((i + 1) % items.length)} aria-label="Next headline" className="grid size-9 shrink-0 place-items-center rounded-md text-mute hover:bg-white/10 hover:text-ink max-md:hidden"><Icon name="down" className="size-4 -rotate-90" /></button>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close the news" : "Show all headlines"} className="grid size-9 shrink-0 place-items-center rounded-md text-mute hover:bg-white/10 hover:text-ink"><Icon name="down" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} /></button>
      </div>
      {open && (
        <div className="max-h-[46dvh] overflow-y-auto border-t border-line px-3 pb-3">
          <ul>
            {items.map((n) => <li key={n.title} className="border-b border-line py-2.5">{title(n, "font-medium")}<span className="block text-xs text-mute">{n.source}, {when(n.at)}</span></li>)}
          </ul>
          <p className="mt-2.5 text-xs text-mute">{live ? "Live through your Webull connection." : saved.official ? "The newest releases from central banks, statistics offices and the WTO, in their own words. Updates by itself through the day." : `Saved ${when(saved.saved)}. Headlines are our own summaries, linked to the source.`}</p>
          {!live && window.MacroExtras?.canLive && <button type="button" onClick={() => void goLive()} disabled={busy} className="mt-2 rounded-lg bg-[#24406b] px-3.5 py-2 text-[13px] font-semibold hover:brightness-125">{busy ? "Loading" : "Load live news from Webull"}</button>}
          {problem && <p role="status" className="mt-2 text-[13px]">{problem}</p>}
        </div>
      )}
    </section>
  );
}
