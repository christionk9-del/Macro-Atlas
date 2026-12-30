"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadCountries, loadStates, type Country, type Kind } from "@/lib/countries";
import { ERA_COLORS } from "@/lib/eras";
import { LONG, marketOf, SHORT, tap, type Leg } from "@/lib/trade";
import { loadTrend, trendBand, trendColors, trendLayer, type TrendFile } from "@/lib/trend";
import { bandColors, bandOf, FIRST_YEAR, LAST_YEAR, metricById, metricsFor, NO_DATA, pointAt, priceOf, stopsFor, type PaletteName, type Price } from "@/lib/metrics";
import { IS_STATIC, loadFlags } from "@/lib/paths";
import { QUESTIONS, type EraState, type Question } from "@/lib/questions";
import { slugOf } from "@/lib/site";
import { useSeries } from "@/lib/useSeries";
import { DEFAULT_BY, readView, writeView, type View } from "@/lib/view";
import { BottomBar } from "./BottomBar";
import { CountryPanel } from "./CountryPanel";
import { Compare, COLORS, Info, Rankings, SaveOver } from "./Drawers";
import { Export } from "./Export";
import { Globe, type GlobeHandle } from "./Globe";
import { AgentHub, useAgentsOn } from "./Agents";
import { Icon } from "./icons";
import { Start, type Trend } from "./Start";
import { Stars } from "./Stars";
import { TopBar, type Drawer } from "./TopBar";
import { Trade } from "./Trade";

// Muted atlas tints, one per map color. Neighbors always differ.
const POLITICAL = ["#c98f5a", "#4f9aa8", "#b5606f", "#8a9a5b", "#6f7fc4", "#c9b06b", "#9a6aa8"];
const DWELL_MS = 400;

function erasOf(q: Question, countries: Country[]): EraState | null {
  if (!("eras" in q)) return null;
  const sides = q.eras.sides.flatMap(([id, start]) => { const place = countries.find((c) => c.iso3 === id); return place ? [{ place, start }] : []; });
  return sides.length === 2 ? { ...q.eras, sides: [sides[0], sides[1]] } : null;
}
/** A stand-in place that covers several, so the camera can frame them together. */
function around(places: Country[]): Country {
  const b = places.map((p) => p.mainBox);
  const box: Country["mainBox"] = [Math.min(...b.map((x) => x[0])), Math.min(...b.map((x) => x[1])), Math.max(...b.map((x) => x[2])), Math.max(...b.map((x) => x[3]))];
  return { ...places[0], mainBox: box, label: [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] };
}

/** `intro` is shown until the globe is ready, and stays if the globe cannot start. */
export function Atlas({ intro }: { intro?: React.ReactNode }) {
  const [countries, setCountries] = useState<Country[] | null>(null);
  const [states, setStates] = useState<Country[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [layer, setLayer] = useState("earth");
  const [kind, setKind] = useState<Kind>("country");
  const [palette, setPalette] = useState<PaletteName>("classic");
  const [day, setDay] = useState(false);
  const [three, setThree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [spin, setSpin] = useState(true);
  const [year, setYear] = useState(LAST_YEAR);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<Country | null>(null);
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState<Country | null>(null);
  const [target, setTarget] = useState<{ place: Country } | null>(null);
  const [drawer, setDrawer] = useState<Drawer>(null);
  // What was open when Save and share opened. The globe keeps showing it, and it comes back afterwards.
  const [under, setUnder] = useState<Drawer>(null);
  const view = drawer === "export" ? under : drawer;
  const [compareBy, setCompareBy] = useState(DEFAULT_BY);
  const [chosen, setChosen] = useState<Country[]>([]);
  const [rankBy, setRankBy] = useState("gdp");
  const [section, setSection] = useState("economics");
  const [mode, setMode] = useState<"places" | "eras">("places");
  const [eras, setEras] = useState<EraState | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [legs, setLegs] = useState<Leg[]>([]);
  const [trend, setTrend] = useState<TrendFile | null>(null);
  const [price, setPrice] = useState<Price | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const agents = useAgentsOn();
  const globe = useRef<GlobeHandle>(null);
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setSpin(false);
    Promise.all([loadCountries(), loadStates(), loadFlags()]).then(([c, s]) => {
      setCountries(c);
      setStates(s);
      setEras(erasOf(QUESTIONS[0], c));
    }, (e: Error) => setNotice(e.message));
  }, []);

  // Choosing a map goes back to the flat view: 3D is for looking at the ground itself.
  const relief = three && layer === "earth";
  useEffect(() => { if (layer !== "earth") setThree(false); }, [layer]);

  const metric = metricById(layer) ?? null;
  const series = useSeries(metric?.id ?? null);
  const bulls = trendLayer(layer);
  useEffect(() => { if (bulls && !trend) loadTrend().then(setTrend, () => setNotice("The bull and bear map did not load. Pick it again to retry.")); }, [bulls, trend]);
  // Compare lights up its places on the plain globe, in the same colors as its lines.
  const lit = useMemo(() => {
    if (view === "trade" && layer === "earth" && legs.length) return new Map(legs.map((l) => [l.iso, (l.side === "long" ? LONG : SHORT)[palette]] as const));
    if (view !== "compare" || layer !== "earth") return null;
    const places = mode === "eras" ? eras?.sides.map((s) => s.place) ?? [] : chosen;
    return places.length ? new Map(places.map((p, i) => [p.iso3, (mode === "eras" ? ERA_COLORS : COLORS)[i]] as const).reverse()) : null;
  }, [view, layer, mode, eras, chosen, legs, palette]);
  const colorOf = useMemo(() => {
    if (lit) return (c: Country) => lit.get(c.iso3) ?? null;
    if (layer === "earth") return null;
    if (bulls) {
      const colors = trendColors(palette);
      return (c: Country) => { const t = c.kind === "country" && trend?.[bulls.kind][c.iso3]; return c.kind !== kind ? null : t ? colors[trendBand(t, bulls.kind)] : NO_DATA; };
    }
    if (!metric) return (c: Country) => (c.kind === kind ? POLITICAL[(c.color - 1) % POLITICAL.length] : null);
    const colors = bandColors(metric, palette);
    const stops = stopsFor(metric, kind);
    const priced = layer === "pe" && price ? priceOf(series, year) : null;
    return (c: Country) => {
      if (c.kind !== kind) return null;
      const p = pointAt(series ?? undefined, c.iso3, year);
      if (priced && (!p || priced(p.value) !== price)) return null;
      return p ? colors[bandOf(stops, p.value)] : NO_DATA;
    };
  }, [lit, layer, metric, series, palette, kind, year, bulls, trend, price]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setYear((y) => {
      if (y >= LAST_YEAR) { setPlaying(false); return y; }
      return y + 1;
    }), 700);
    return () => clearInterval(t);
  }, [playing]);
  const play = () => {
    if (playing) return setPlaying(false);
    // Plain Earth does not change with time, so show something that does.
    const spans = layer !== "earth" && layer !== "political" && !bulls && layer !== "home-price" && layer !== "rent" && layer !== "pe" && layer !== "gdp-growth" && layer !== "unemployment" && layer !== "trade-balance" && layer !== "violent-crime" && layer !== "property-crime";
    if (!spans) setLayer("gdp-per-capita");
    if (year >= LAST_YEAR) setYear(FIRST_YEAR + (kind === "state" ? 10 : 0));
    setPlaying(true);
  };

  const changeKind = useCallback((k: Kind) => {
    setKind(k);
    setLayer((l) => (k === "state" && trendLayer(l) || metricById(l) && !metricsFor(k).some((m) => m.id === l) ? "gdp-per-capita" : l));
    setRankBy((r) => (metricsFor(k).some((m) => m.id === r) ? r : "gdp"));
  }, []);
  const choose = useCallback((c: Country, open = "economics") => {
    clearTimeout(dwell.current);
    setSection(open);
    setPlace(c);
    setPinned(true);
    setTarget({ place: c });
    if (c.kind === "state" || c.iso3 !== "USA") changeKind(c.kind);
    if (innerWidth <= 760) setDrawer(null);
  }, [changeKind]);
  /** The drop-down a country opens on. */
  const home = bulls || layer === "pe" ? "markets" : "economics";
  const toTrade = (c: Country) => {
    if (c.kind === "state") return setNotice("Trades are built from countries. Pick a country instead.");
    const next = tap(legs, c);
    if (next.problem) return setNotice(next.problem);
    setNotice(null);
    setLegs(next.legs);
  };
  const select = (c: Country) => (drawer === "trade" ? toTrade(c) : choose(c, home));
  const pickKind = (k: Kind) => {
    changeKind(k);
    const usa = countries?.find((c) => c.iso3 === "USA");
    if (k === "state" && place && place.kind !== "state" && usa) setPlace(usa);
    if (k === "state" && usa) setTarget({ place: { ...usa, kind: "state", label: [-97, 38.5], mainBox: [-104, 32, -90, 45] } });
    if (k === "country") { if (place?.kind === "state") setPlace(usa ?? null); globe.current?.home(); }
  };

  // Hovering fills the panel unless a place is pinned. Once something is showing, it takes a
  // longer pause to replace it, so the cursor can travel to the panel across other places.
  const onHover = useCallback((c: Country | null) => {
    setHovered((was) => {
      if (was === c) return was;
      clearTimeout(dwell.current);
      if (c && !pinned && innerWidth > 760 && drawer !== "trade") dwell.current = setTimeout(() => { setSection(home); setPlace(c); }, DWELL_MS);
      return c;
    });
  }, [pinned, drawer, home]);
  const closePanel = useCallback(() => { setPlace(null); setPinned(false); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (drawer === "export") setDrawer(under);
      else if (drawer) { setDrawer(null); setQuestion(null); }
      else closePanel();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawer, under, closePanel]);

  const everywhere = useMemo(() => [...(countries ?? []), ...states], [countries, states]);
  const peersOf = (k: Kind) => (k === "state" ? states : countries ?? []);
  const openDrawer = (d: Drawer) => {
    if (d === "export") { setUnder(view); return setDrawer(d); }
    if (d === null && drawer === "export") return setDrawer(under);
    setQuestion(null);
    if (d === "compare" && !chosen.length && place) setChosen([place]);
    if (d === "trade") {
      closePanel();
      if (kind === "state") { changeKind("country"); globe.current?.home(); }
    }
    if (d === "agents" && innerWidth <= 760) closePanel();
    setDrawer(d);
  };
  const ask = (q: Question) => {
    if (!countries) return;
    closePanel();
    setPlaying(false);
    setLayer("earth");
    let shown: Country[];
    if ("eras" in q) {
      const next = erasOf(q, countries);
      if (!next) return;
      setEras(next);
      setMode("eras");
      changeKind("country");
      shown = next.sides.map((s) => s.place);
    } else {
      shown = q.places.flatMap((id) => everywhere.find((p) => p.iso3 === id) ?? []);
      setChosen(shown);
      setMode("places");
      setCompareBy(q.measure);
      changeKind(shown[0]?.kind ?? "country");
    }
    setQuestion(q);
    setDrawer("compare");
    setTarget({ place: around(shown) });
  };
  const follow = (t: Trend) => {
    const c = countries?.find((x) => x.iso3 === t.iso3);
    if (!c) return;
    if (t.topic) window.MacroExtras?.topic(t.topic, t.item);
    choose(c, t.section);
  };
  const goHome = () => { setDrawer(null); setQuestion(null); closePanel(); setPlaying(false); setLayer("earth"); changeKind("country"); globe.current?.home(); };

  // The address bar follows the view, and a shared address opens the same view again.
  const opened = useRef(false);
  useEffect(() => {
    if (IS_STATIC || !ready || !countries || opened.current) return;
    opened.current = true;
    show(readView(location.search));
  }, [ready, countries]);
  /** Puts back everything an address remembers. */
  const show = (v: View) => {
    if (!countries) return;
    const spot = (id: string) => everywhere.find((p) => p.iso3 === id);
    const again = opened.current && drawer !== null;
    if (again) { setDrawer(null); setQuestion(null); closePanel(); }
    setPlaying(false);
    setYear(v.year ?? LAST_YEAR);
    if (v.colors || again) setPalette(v.colors ?? "classic");
    setPrice(v.price ?? null);
    setCompareBy(v.by ?? DEFAULT_BY);
    const q = QUESTIONS.find((x) => x.id === v.ask);
    if (q) ask(q);
    else {
      if (v.kind === "state") pickKind("state"); else if (again) changeKind("country");
      if (v.map || again) setLayer(v.map ?? "earth");
      const found = (v.kind === "state" ? states : countries).find((c) => slugOf(c.name) === v.place)
        ?? countries.find((c) => slugOf(c.name) === v.place);
      if (found) choose(found);
      const compared = v.compare?.flatMap((id) => spot(id) ?? []) ?? [];
      const [from, to] = v.eras?.sides.map(([id, start]) => ({ place: spot(id), start })) ?? [];
      if (v.trade) { setLegs(v.trade); setDrawer("trade"); }
      else if (v.rank) { setRankBy(v.rank); setDrawer("rankings"); }
      else if (v.eras && from?.place && to?.place) {
        setEras({ measure: v.eras.measure, span: v.eras.span, sides: [{ place: from.place, start: from.start }, { place: to.place, start: to.start }] });
        setMode("eras"); setDrawer("compare"); setTarget({ place: around([from.place, to.place]) });
      } else if (compared.length) { setChosen(compared); setMode("places"); setDrawer("compare"); setTarget({ place: around(compared) }); }
    }
    setDay(v.look === "day");
    setThree(v.look === "3d" && !IS_STATIC);
    if (v.at) { setSpin(false); setTarget(null); globe.current?.look(v.at); }
  };
  /** The address of what is showing. */
  const link = (camera: boolean) => writeView({
    kind, place: pinned ? place : null, layer, ask: question?.id ?? null, rank: view === "rankings" ? rankBy : null,
    compare: view === "compare" && mode === "places" ? chosen.map((c) => c.iso3) : [], trade: view === "trade" ? legs : null,
    year, look: relief ? "3d" : day ? "day" : "night", colors: palette, price, by: compareBy,
    eras: view === "compare" && mode === "eras" && eras ? { measure: eras.measure, span: eras.span, sides: [[eras.sides[0].place.iso3, eras.sides[0].start], [eras.sides[1].place.iso3, eras.sides[1].start]] } : null,
    at: camera ? globe.current?.camera() : null,
  });
  useEffect(() => {
    if (IS_STATIC || !opened.current) return;
    const url = link(false);
    if (url !== location.pathname + location.search) history.replaceState(history.state, "", url);
  }, [ready, kind, place, pinned, layer, question, view, rankBy, mode, chosen, legs, year, relief, day, palette, price, compareBy, eras]);

  const full = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => setNotice("This browser does not allow full screen here."));
  };
  const tool = "grid size-10 place-items-center text-ink/90 hover:bg-white/10";

  return (
    <main className="globe-page relative h-dvh w-screen overflow-hidden" data-sheet={place !== null || question !== null || drawer === "trade"} data-ask={drawer === "compare" && !place} data-side={(drawer === "trade" || drawer === "agents" || drawer === "export") && !place}>
      <Stars />
      {countries && (
        <Globe ref={globe} countries={countries} states={states} showStates={kind === "state"} colorOf={colorOf} day={day || relief} relief={relief}
          selected={place} hovered={hovered} target={target} spin={spin && !relief && !pinned && !hovered && !drawer}
          onHover={onHover} onSelect={select} onReady={() => setReady(true)} onLoading={setLoading} onNotice={setNotice} />
      )}
      {!ready && (intro ?? (!notice && <p className="absolute inset-0 grid place-items-center text-sm text-mute">Loading the globe</p>))}

      {relief && loading && <p role="status" className={`glass pointer-events-none absolute top-[62%] left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] font-semibold ${place ? "max-md:top-[260px]" : "max-md:top-[330px]"}`}>Loading the ground</p>}

      {ready && !drawer && <div className={place ? "max-md:hidden" : ""}><Start onAsk={ask} onTrend={follow} trends={!place} /></div>}

      <TopBar places={everywhere} onPick={(c) => choose(c)} onHome={goHome} drawer={drawer} onDrawer={(d) => { setRole(null); openDrawer(d); }} />

      <div className={place || question || drawer === "trade" || drawer === "agents" || drawer === "export" ? "max-md:hidden" : ""}>
        <BottomBar layer={layer} onLayer={(l) => { setPlaying(false); setLayer(l); }} kind={kind} onKind={pickKind} metric={metric} series={series}
          palette={palette} year={year} onYear={(y) => { setPlaying(false); setYear(y); }} playing={playing} onPlay={play} drawer={drawer} onDrawer={openDrawer} trend={trend} price={price} onPrice={setPrice} />
      </div>

      <div className={`absolute top-1/2 right-3 z-10 flex -translate-y-1/2 flex-col items-end gap-2.5 max-md:translate-y-0 ${place || drawer ? "max-md:top-18" : "max-md:top-61"}`}>
        <div className="glass overflow-hidden rounded-lg max-md:hidden">
          <button type="button" className={tool} onClick={() => globe.current?.zoom(0.6)} aria-label="Zoom in"><Icon name="plus" className="size-[18px]" /></button>
          <button type="button" className={`${tool} border-t border-line`} onClick={() => globe.current?.zoom(1.6)} aria-label="Zoom out"><Icon name="minus" className="size-[18px]" /></button>
        </div>
        <div className="glass overflow-hidden rounded-lg">
          <button type="button" className={`${tool} border-b border-line ${layer === "political" ? "text-signal" : ""}`} onClick={() => { setPlaying(false); setLayer(layer === "political" ? "earth" : "political"); }} aria-pressed={layer === "political"} aria-label="Political map" title="Political map"><Icon name="map" className="size-[18px]" /></button>
          <button type="button" className={tool} onClick={() => globe.current?.home()} aria-label="Show the whole globe"><Icon name="target" className="size-[18px]" /></button>
          {!IS_STATIC && <button type="button" className={`${tool} border-t border-line ${relief ? "text-signal" : ""}`} onClick={() => { setPlaying(false); setLayer("earth"); setThree(!relief); }} aria-pressed={relief} aria-label="3D view" title="3D view"><span className="text-[13px] font-bold">3D</span></button>}
          {!relief && <button type="button" className={`${tool} border-t border-line`} onClick={() => setDay(!day)} aria-pressed={day} aria-label={day ? "Switch to night" : "Switch to day"}><Icon name={day ? "moon" : "sun"} className="size-[18px]" /></button>}
          <button type="button" className={`${tool} border-t border-line max-md:hidden`} onClick={full} aria-label="Full screen"><Icon name="full" className="size-[18px]" /></button>
          {!IS_STATIC && <button type="button" className={`${tool} border-t border-line ${drawer === "export" ? "text-signal" : ""}`} onClick={() => openDrawer(drawer === "export" ? null : "export")} aria-pressed={drawer === "export"} aria-label="Save and share" title="Save and share"><Icon name="save" className="size-[18px]" /></button>}
        </div>
        {relief && (
          // Phones have no other zoom buttons, so here they sit beside the tilt buttons.
          <div role="group" aria-label="3D camera" className="glass grid grid-cols-2 overflow-hidden rounded-lg md:grid-cols-1">
            <button type="button" className={`${tool} md:hidden`} onClick={() => globe.current?.zoom(0.6)} aria-label="Zoom in"><Icon name="plus" className="size-[18px]" /></button>
            <button type="button" className={`${tool} border-l border-line md:hidden`} onClick={() => globe.current?.zoom(1.6)} aria-label="Zoom out"><Icon name="minus" className="size-[18px]" /></button>
            <button type="button" className={`${tool} max-md:border-t max-md:border-line`} onClick={() => globe.current?.orbit(0, 12)} aria-label="Tilt toward the horizon" title="Tilt toward the horizon"><Icon name="up" className="size-[18px]" /></button>
            <button type="button" className={`${tool} border-t border-line max-md:border-l`} onClick={() => globe.current?.orbit(0, -12)} aria-label="Tilt to look down" title="Tilt to look down"><Icon name="down" className="size-[18px]" /></button>
            <button type="button" className={`${tool} border-t border-line max-md:col-span-2 max-md:w-full`} onClick={() => globe.current?.orbit(30, 0)} aria-label="Turn the view" title="Turn"><Icon name="turn" className="size-[18px]" /></button>
          </div>
        )}
      </div>

      {place && (
        <section aria-label={place.name} onPointerEnter={() => clearTimeout(dwell.current)}
          className={`glass absolute z-20 overflow-hidden rounded-xl ${drawer === "export" ? "max-md:hidden" : ""} max-md:inset-x-2 max-md:bottom-2 max-md:max-h-[54dvh] md:top-[72px] md:left-3 md:max-h-[calc(100dvh-86px)] md:w-[310px]`}>
          <CountryPanel key={`${place.iso3} ${section}`} open={section} country={place} peers={peersOf(place.kind)} year={year} pinned={pinned} onPin={() => setPinned(!pinned)} onClose={closePanel}
            onTrade={place.kind === "country" && !legs.some((l) => l.iso === place.iso3) && (marketOf(place.iso3).fund || marketOf(place.iso3).code) ? () => { toTrade(place); openDrawer("trade"); } : undefined} />
        </section>
      )}

      <SaveOver value={IS_STATIC ? null : () => openDrawer("export")}>
      {drawer === "rankings" && <Rankings peers={peersOf(kind)} kind={kind} metricId={rankBy} onMetric={setRankBy} year={year} palette={palette} selected={place} onPick={(c) => choose(c)} onClose={() => setDrawer(null)} />}
      {drawer === "compare" && eras && (
        <Compare places={everywhere} chosen={chosen} onChosen={setChosen} eras={eras} onEras={setEras} mode={mode} onMode={setMode} measure={compareBy} onMeasure={setCompareBy} question={question} year={year}
          onClose={() => { setDrawer(null); setQuestion(null); }} />
      )}
      {drawer === "trade" && countries && <Trade places={countries} legs={legs} onLegs={setLegs} onTap={toTrade} year={year} palette={palette} onAsk={agents ? () => { setRole("trade"); openDrawer("agents"); } : undefined} onClose={() => setDrawer(null)} />}
      </SaveOver>
      {drawer === "agents" && <AgentHub ai={agents} role={role} onRole={setRole} legs={legs} place={place} onShow={(show) => {
        if (show.map) { setPlaying(false); if (show.area) changeKind(show.area); setLayer(show.map); }
        const c = show.place && everywhere.find((p) => p.iso3 === show.place);
        if (c) { changeKind(c.kind); setTarget({ place: c }); }
      }} onClose={() => setDrawer(null)} />}
      {drawer === "export" && (
        <Export globe={globe} chosen={under === "compare" && mode === "places" ? chosen : []} link={() => link(true)} onClose={() => openDrawer(null)} onOpen={(url) => show(readView(url.slice(1)))}
          showing={{ layer, kind, metric, series, year, palette, price, trend, place, peers: peersOf(kind), relief,
            lit: lit ? [...lit].map(([id, color]) => ({ color, label: everywhere.find((p) => p.iso3 === id)?.name ?? id })).reverse() : [] }} />
      )}
      {drawer === "info" && <Info palette={palette} onPalette={setPalette} spin={spin} onSpin={setSpin} onClose={() => setDrawer(null)} />}

      {notice && (
        <div role="alert" className="glass absolute bottom-32 left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg px-4 py-2.5 text-sm">
          {notice}<button type="button" onClick={() => setNotice(null)} className="text-mute underline underline-offset-2">Dismiss</button>
        </div>
      )}
    </main>
  );
}
