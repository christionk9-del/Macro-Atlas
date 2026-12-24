"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadCountries, loadStates, type Country, type Kind } from "@/lib/countries";
import { bandColors, bandOf, metricById, metricsFor, NO_DATA, pointAt, stopsFor, type PaletteName } from "@/lib/metrics";
import { loadFlags } from "@/lib/paths";
import { useSeries } from "@/lib/useSeries";
import { BottomBar, FIRST_YEAR, LAST_YEAR } from "./BottomBar";
import { CountryPanel } from "./CountryPanel";
import { Compare, Info, Rankings } from "./Drawers";
import { Globe, type GlobeHandle } from "./Globe";
import { Icon } from "./icons";
import { Stars } from "./Stars";
import { TopBar, type Drawer } from "./TopBar";

// Muted atlas tints, one per map color. Neighbors always differ.
const POLITICAL = ["#c98f5a", "#4f9aa8", "#b5606f", "#8a9a5b", "#6f7fc4", "#c9b06b", "#9a6aa8"];
const OPEN_MS = 150;
const SWITCH_MS = 400;

export function Atlas() {
  const [countries, setCountries] = useState<Country[] | null>(null);
  const [states, setStates] = useState<Country[]>([]);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [layer, setLayer] = useState("earth");
  const [kind, setKind] = useState<Kind>("country");
  const [palette, setPalette] = useState<PaletteName>("classic");
  const [day, setDay] = useState(false);
  const [spin, setSpin] = useState(true);
  const [year, setYear] = useState(LAST_YEAR);
  const [playing, setPlaying] = useState(false);
  const [place, setPlace] = useState<Country | null>(null);
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState<Country | null>(null);
  const [target, setTarget] = useState<{ place: Country } | null>(null);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [chosen, setChosen] = useState<Country[]>([]);
  const [rankBy, setRankBy] = useState("gdp");
  const globe = useRef<GlobeHandle>(null);
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setSpin(false);
    Promise.all([loadCountries(), loadStates(), loadFlags()]).then(([c, s]) => {
      setCountries(c);
      setStates(s);
      if (innerWidth > 760) setPlace(c.find((x) => x.iso3 === "USA") ?? null);
    }, (e: Error) => setNotice(e.message));
  }, []);

  const metric = metricById(layer) ?? null;
  const series = useSeries(metric?.id ?? null);
  const colorOf = useMemo(() => {
    if (layer === "earth") return null;
    if (!metric) return (c: Country) => (c.kind === kind ? POLITICAL[(c.color - 1) % POLITICAL.length] : null);
    const colors = bandColors(metric, palette);
    const stops = stopsFor(metric, kind);
    return (c: Country) => {
      if (c.kind !== kind) return null;
      const p = pointAt(series ?? undefined, c.iso3, year);
      return p ? colors[bandOf(stops, p.value)] : NO_DATA;
    };
  }, [layer, metric, series, palette, kind, year]);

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
    const spans = layer !== "earth" && layer !== "political" && layer !== "gdp-growth" && layer !== "unemployment" && layer !== "trade-balance";
    if (!spans) setLayer("gdp-per-capita");
    if (year >= LAST_YEAR) setYear(FIRST_YEAR + (kind === "state" ? 10 : 0));
    setPlaying(true);
  };

  const changeKind = useCallback((k: Kind) => {
    setKind(k);
    setLayer((l) => (k === "state" && metricById(l) && !metricsFor(k).some((m) => m.id === l) ? "gdp-per-capita" : l));
    setRankBy((r) => (metricsFor(k).some((m) => m.id === r) ? r : "gdp"));
  }, []);
  const choose = useCallback((c: Country) => {
    clearTimeout(dwell.current);
    setPlace(c);
    setPinned(true);
    setTarget({ place: c });
    if (c.kind === "state" || c.iso3 !== "USA") changeKind(c.kind);
    if (innerWidth <= 760) setDrawer(null);
  }, [changeKind]);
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
      if (c && !pinned && innerWidth > 760) dwell.current = setTimeout(() => setPlace(c), place ? SWITCH_MS : OPEN_MS);
      return c;
    });
  }, [pinned, place]);
  const closePanel = useCallback(() => { setPlace(null); setPinned(false); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (drawer) setDrawer(null);
      else closePanel();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [drawer, closePanel]);

  const everywhere = useMemo(() => [...(countries ?? []), ...states], [countries, states]);
  const peersOf = (k: Kind) => (k === "state" ? states : countries ?? []);
  const openDrawer = (d: Drawer) => {
    if (d === "compare" && !chosen.length && place) setChosen([place]);
    setDrawer(d);
  };
  const full = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => setNotice("This browser does not allow full screen here."));
  };
  const tool = "grid size-10 place-items-center text-ink/90 hover:bg-white/10";

  return (
    <main className="relative h-dvh w-screen overflow-hidden" data-sheet={place !== null}>
      <Stars />
      {countries && (
        <Globe ref={globe} countries={countries} states={states} showStates={kind === "state"} colorOf={colorOf} day={day}
          selected={place} hovered={hovered} target={target} spin={spin && !pinned && !hovered && !drawer}
          onHover={onHover} onSelect={choose} onReady={() => setReady(true)} onNotice={setNotice} />
      )}
      {!ready && !notice && <p className="absolute inset-0 grid place-items-center text-sm text-mute">Loading the globe</p>}

      <TopBar places={everywhere} onPick={choose} drawer={drawer} onDrawer={openDrawer} />

      <div className={place ? "max-md:hidden" : ""}>
        <BottomBar layer={layer} onLayer={(l) => { setPlaying(false); setLayer(l); }} kind={kind} onKind={pickKind} metric={metric} series={series}
          palette={palette} year={year} onYear={(y) => { setPlaying(false); setYear(y); }} playing={playing} onPlay={play} drawer={drawer} />
      </div>

      <div className="absolute top-1/2 right-3 z-10 flex -translate-y-1/2 flex-col gap-2.5 max-md:top-18 max-md:translate-y-0">
        <div className="glass overflow-hidden rounded-lg max-md:hidden">
          <button type="button" className={tool} onClick={() => globe.current?.zoom(0.6)} aria-label="Zoom in"><Icon name="plus" className="size-[18px]" /></button>
          <button type="button" className={`${tool} border-t border-line`} onClick={() => globe.current?.zoom(1.6)} aria-label="Zoom out"><Icon name="minus" className="size-[18px]" /></button>
        </div>
        <div className="glass overflow-hidden rounded-lg">
          <button type="button" className={tool} onClick={() => globe.current?.home()} aria-label="Show the whole globe"><Icon name="target" className="size-[18px]" /></button>
          <button type="button" className={`${tool} border-t border-line`} onClick={() => setDay(!day)} aria-pressed={day} aria-label={day ? "Switch to night" : "Switch to day"}><Icon name={day ? "moon" : "sun"} className="size-[18px]" /></button>
          <button type="button" className={`${tool} border-t border-line max-md:hidden`} onClick={full} aria-label="Full screen"><Icon name="full" className="size-[18px]" /></button>
        </div>
      </div>

      {place && (
        <section aria-label={place.name} onPointerEnter={() => clearTimeout(dwell.current)}
          className="glass absolute z-20 overflow-hidden rounded-xl max-md:inset-x-2 max-md:bottom-2 max-md:max-h-[54dvh] md:top-[72px] md:left-3 md:max-h-[calc(100dvh-86px)] md:w-[310px]">
          <CountryPanel key={place.iso3} country={place} peers={peersOf(place.kind)} year={year} pinned={pinned} onPin={() => setPinned(!pinned)} onClose={closePanel} />
        </section>
      )}

      {drawer === "rankings" && <Rankings peers={peersOf(kind)} kind={kind} metricId={rankBy} onMetric={setRankBy} year={year} palette={palette} selected={place} onPick={choose} onClose={() => setDrawer(null)} />}
      {drawer === "compare" && <Compare places={everywhere} chosen={chosen} onChosen={setChosen} year={year} onClose={() => setDrawer(null)} />}
      {drawer === "info" && <Info palette={palette} onPalette={setPalette} spin={spin} onSpin={setSpin} onClose={() => setDrawer(null)} />}

      {notice && (
        <div role="alert" className="glass absolute bottom-32 left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg px-4 py-2.5 text-sm">
          {notice}<button type="button" onClick={() => setNotice(null)} className="text-mute underline underline-offset-2">Dismiss</button>
        </div>
      )}
    </main>
  );
}
