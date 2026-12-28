"use client";

import { useEffect, useRef, useState } from "react";
import type { Series } from "@/lib/adapters/types";
import type { Country, Kind } from "@/lib/countries";
import { cite, fileName, globeImage, saveFile, type FileKind, type Legend, type Words } from "@/lib/exportImage";
import { ECB_CODES, ECB_NOTICE, EXPORT_METRICS, freeOnly, MARKET_FILES } from "@/lib/exportable";
import { getJson } from "@/lib/getJson";
import { bandColors, formatStop, formatValue, metricById, metricsFor, NO_DATA, pointAt, priceOf, sourceOf, stopsFor, type Metric, type PaletteName, type Price } from "@/lib/metrics";
import { paths } from "@/lib/paths";
import { keepViews, MAX_VIEWS, readViews, type SavedView } from "@/lib/savedViews";
import { SITE } from "@/lib/site";
import { BANDS, TREND_SOURCE, trendColors, trendLayer, trendMonth, type TrendFile } from "@/lib/trend";
import { usePro } from "@/lib/usePro";
import { Shell } from "./Drawers";
import type { GlobeHandle } from "./Globe";
import { Icon } from "./icons";

interface Showing {
  layer: string; kind: Kind; metric: Metric | null; series: Series | null | undefined; year: number; palette: PaletteName; price: Price | null; trend: TrendFile | null;
  place: Country | null; peers: Country[]; /** Places lit up by Compare or Trade. */ lit: { color: string; label: string }[]; relief: boolean;
}

/** The title, legend and sources that belong to the map on the globe. */
export function wordsFor(v: Showing): Omit<Words, "branded"> {
  const { metric, series, year, palette, place, peers, kind } = v;
  if (v.lit.length) return { title: v.lit.map((l) => l.label).join(", "), legend: { keys: v.lit }, sources: [] };
  const bulls = trendLayer(v.layer);
  if (bulls && v.trend) {
    const days = Object.values(v.trend[bulls.kind]).map((t) => t.at).sort(), source = TREND_SOURCE[bulls.kind]();
    const mine = place && v.trend[bulls.kind][place.iso3];
    return {
      title: bulls.kind === "stocks" ? "Share prices against their 10-month average" : "Currencies in dollars against their 40-week average",
      subtitle: place ? `${place.name}: ${mine ? `${formatValue(mine.off, "percent")} from its average, ${trendMonth(mine.at)}` : "No data"}` : undefined,
      legend: { bar: { colors: trendColors(palette), names: [...BANDS] }, keys: [{ color: NO_DATA, label: "No data" }] },
      sources: [`${source.name}, ${[...new Set([days[0], days.at(-1)!])].map(trendMonth).join(" to ")}. Averages worked out by Macro Atlas`],
    };
  }
  if (metric && series) {
    const priced = metric.id === "pe" && v.price ? priceOf(series, year) : null, by = new Map<string, number[]>();
    for (const p of peers) {
      const point = pointAt(series, p.iso3, year);
      if (!point || (priced && priced(point.value) !== v.price)) continue;
      const name = sourceOf(series, p.iso3)?.name ?? "";
      by.set(name, [...(by.get(name) ?? []), point.year]);
    }
    const mine = place && place.kind === kind ? pointAt(series, place.iso3, year) : null;
    const colors = bandColors(metric, palette), stops = stopsFor(metric, kind);
    return {
      title: `${metric.label}, ${year}${kind === "state" ? ", US states" : ""}${v.price && priced ? `: ${v.price} third` : ""}`,
      subtitle: [place && place.kind === kind && `${place.name}: ${mine ? `${formatValue(mine.value, metric.format)} (${mine.year})` : "No data"}`, metric.format === "rate" && "Per 100,000 people", "Each place shows its latest figure up to three years old"].filter(Boolean).join(". "),
      legend: { bar: { colors, ticks: stops.map((s) => formatStop(s, metric.format)) }, keys: [{ color: NO_DATA, label: "No data" }] } satisfies Legend,
      sources: [...by].map(([name, years]) => cite(name, years)),
    };
  }
  const what = v.layer === "political" ? "Political map" : v.relief ? "3D view" : "Earth view";
  return { title: place ? place.name : what, subtitle: place ? what : undefined, sources: [] };
}

const head = "mb-2 text-[13.5px] font-semibold";
const wide = "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-line px-3 text-left text-[13.5px] hover:bg-white/10 disabled:opacity-55 disabled:hover:bg-transparent";
const strong = "min-h-11 flex-1 rounded-lg bg-[#24406b] px-4 text-sm font-semibold hover:brightness-125 disabled:opacity-50";

export function Export({ showing, chosen, globe, link, onOpen, onClose }: {
  showing: Showing; /** The places in Compare. */ chosen: Country[]; globe: React.RefObject<GlobeHandle | null>; /** The address of this view, camera included. */ link: () => string;
  onOpen: (url: string) => void; onClose: () => void;
}) {
  const pro = usePro();
  return (
    <Shell title="Save and share" half onClose={onClose}>
      <Picture showing={showing} globe={globe} pro={pro} />
      <Views link={link} suggest={wordsFor(showing).title} onOpen={onOpen} />
      <Files showing={showing} chosen={chosen} pro={pro} />
    </Shell>
  );
}

function Picture({ showing, globe, pro }: { showing: Showing; globe: React.RefObject<GlobeHandle | null>; pro: boolean }) {
  const [clean, setClean] = useState(true);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  const [made, setMade] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);
  const always = freeOnly(showing.metric?.id) && !showing.lit.length;
  const waiting = showing.metric ? !showing.series : !!trendLayer(showing.layer) && !showing.trend;
  const make = async (kind: FileKind) => {
    setBusy(true);
    setMade(null);
    setSay("Drawing in high resolution. This can take a few seconds.");
    try {
      const phone = matchMedia("(pointer: coarse)").matches;
      const shot = await globe.current!.shoot(phone ? 2400 : 3840), words = wordsFor(showing);
      const blob = await globeImage(shot, { ...words, branded: !pro || !clean || always }, kind);
      shot.canvas.width = shot.canvas.height = 0;
      const name = fileName(words.title, kind), done = await saveFile(blob, name);
      setMade({ blob, name, url: URL.createObjectURL(blob) });
      setSay(`${done ? "Done." : "Ready. Tap Save image."}${shot.sharp ? "" : " Some map detail was still loading, so try again for a sharper picture."}`);
    } catch (e) { setSay((e as Error).message || "The image could not be made. Try again."); }
    setBusy(false);
  };
  return (
    <section aria-label="Image">
      <h3 className={head}>Image of this view</h3>
      <div className="flex gap-2">
        <button type="button" className={strong} disabled={busy || waiting} onClick={() => void make("png")}>PNG</button>
        <button type="button" className={strong} disabled={busy || waiting} onClick={() => void make("svg")}>SVG</button>
      </div>
      {pro && !always && <label className="mt-1 flex min-h-11 cursor-pointer items-center justify-between text-[13px]">Leave out the Macro Atlas name
        <input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} className="size-4 accent-signal" /></label>}
      <p role="status" className="mt-2 text-[13px] text-mute">{say || "Sources, years and map credits are always on the image."}{!say && !pro && " The free image has a small Macro Atlas mark."}{!say && pro && always && " This map keeps the Macro Atlas mark, because its data may not be sold."}</p>
      {made && (
        <div className="mt-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={made.url} alt="The image that was made" className="max-h-40 rounded-lg border border-line" />
          <button type="button" className={`${wide} mt-2`} onClick={() => void saveFile(made.blob, made.name)}>Save image<Icon name="save" className="size-[18px] text-mute" /></button>
        </div>
      )}
    </section>
  );
}

function Views({ link, suggest, onOpen }: { link: () => string; suggest: string; onOpen: (url: string) => void }) {
  const [views, setViews] = useState(readViews);
  const [name, setName] = useState("");
  const [say, setSay] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const keep = (list: SavedView[], done: string) => { setViews(list); setSay(keepViews(list) ? done : "This browser is blocking storage, so views are lost when you close the page."); };
  const share = async () => {
    const url = SITE + link();
    try {
      if (matchMedia("(pointer: coarse)").matches && navigator.share) await navigator.share({ url, title: suggest });
      else { await navigator.clipboard.writeText(url); setSay("Link copied."); }
    } catch (e) { if ((e as Error).name !== "AbortError") setSay(url); }
  };
  return (
    <section aria-label="Views" className="mt-5 border-t border-line pt-4">
      <h3 className={head}>This view</h3>
      <button type="button" className={wide} onClick={() => void share()}>Share a link to it<Icon name="link" className="size-[18px] text-mute" /></button>
      <form className="mt-2 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (views.length >= MAX_VIEWS) return setSay(`You can keep ${MAX_VIEWS} views. Delete one first.`);
        keep([{ name: name.trim() || suggest, url: link(), at: new Date().toISOString() }, ...views], "Saved in this browser.");
        setName("");
      }}>
        <input ref={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label="Name for this view" placeholder={suggest} className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-base outline-none focus:border-signal md:text-sm" />
        <button type="submit" className="h-11 rounded-lg bg-[#24406b] px-4 text-sm font-semibold hover:brightness-125">Save</button>
      </form>
      <p role="status" className="mt-1.5 text-[13px] break-all text-mute">{say}</p>
      {views.length > 0 && (
        <ul aria-label="My views">
          {views.map((v, i) => (
            <li key={v.at + v.name} className="flex items-center border-b border-line last:border-0">
              <button type="button" onClick={() => onOpen(v.url)} className="min-h-11 min-w-0 flex-1 truncate rounded-md px-1 text-left text-[13.5px] hover:bg-white/10">{v.name}</button>
              <button type="button" aria-label={`Delete view: ${v.name}`} onClick={() => { keep(views.filter((_, j) => j !== i), "Deleted."); field.current?.focus({ preventScroll: true }); }} className="grid size-11 shrink-0 place-items-center text-mute hover:text-ink"><Icon name="close" className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Files({ showing, chosen, pro }: { showing: Showing; chosen: Country[]; pro: boolean }) {
  const { place, metric, kind } = showing;
  const [market, setMarket] = useState("USD");
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  useEffect(() => {
    if (!place) return;
    let gone = false;
    getJson(paths.markets).then((m) => {
      const code = place.kind === "state" ? "USD" : (m as { cur: Record<string, string> }).cur[place.iso3];
      if (!gone && ECB_CODES.includes(code)) setMarket(code);
    }, () => {});
    return () => { gone = true; };
  }, [place]);
  const get = async (query: string) => {
    setBusy(true);
    setSay("Getting the figures");
    try {
      const res = await fetch(`/api/export?${query}`);
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error);
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "macro-atlas.csv";
      setSay(await saveFile(await res.blob(), name) ? `Done: ${name}` : "Tap again to save it.");
    } catch (e) { setSay((e as Error).message || "The file did not load. Try again."); }
    setBusy(false);
  };
  const names = new Intl.DisplayNames("en", { type: "currency" });
  const sold = metric && EXPORT_METRICS.includes(metric) && metricsFor(kind).includes(metric);
  const file = (label: string, query: string) => <button key={query} type="button" className={`${wide} mt-2`} disabled={!pro || busy} onClick={() => void get(query)}>{label}<Icon name="save" className="size-[18px] text-mute" /></button>;
  return (
    <section aria-label="Data files" className="mt-5 border-t border-line pt-4">
      <h3 className={head}>Figures as a CSV file{!pro && <span className="ml-2 rounded bg-gold/12 px-1.5 py-0.5 text-xs font-medium text-gold">Pro</span>}</h3>
      <p className="text-[13px] text-mute">{pro ? "Every row has its source and date." : "CSV files will come with Pro, which is not on sale yet."}</p>
      {place && file(`${place.name}: all indicators`, `places=${place.iso3}`)}
      {chosen.length > 1 && file(`Compared places: ${chosen.map((c) => c.name).join(", ")}`, `places=${chosen.map((c) => c.iso3).join(",")}`)}
      {sold && file(`${metric.label}: every ${kind === "state" ? "state" : "country"}`, `measure=${metric.id}${kind === "state" ? "&area=us" : ""}`)}
      {metric && !sold && <p className="mt-2 text-[13px] text-mute">{metricById(metric.id)!.label} can&rsquo;t be downloaded, because its source limits paid use.</p>}
      <label className="mt-3 block text-[13px] text-mute">Currency or market
        <select value={market} disabled={!pro} onChange={(e) => setMarket(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-line bg-card px-3 text-sm text-ink disabled:opacity-55">
          <optgroup label="For 1 euro, daily">{ECB_CODES.map((c) => <option key={c} value={c}>{names.of(c)} ({c})</option>)}</optgroup>
          <optgroup label="Oil, gas and bonds">{MARKET_FILES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>
        </select>
      </label>
      {file("Download this series", `market=${market}`)}
      {ECB_CODES.includes(market) && <p className="mt-1.5 text-xs text-mute">{ECB_NOTICE}</p>}
      <p role="status" className="mt-1.5 text-[13px] text-mute">{say}</p>
    </section>
  );
}
