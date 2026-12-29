"use client";

import { useState } from "react";
import type { Country } from "@/lib/countries";
import { cite } from "@/lib/exportImage";
import { formatValue } from "@/lib/metrics";
import { paths } from "@/lib/paths";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";
import { Chart } from "./Chart";
import { Scores } from "./Scores";

type Points = [number, number][];
interface CrimeFile {
  /** p: rate by year, n: victims, m and f: rates for men and women. */
  countries: Record<string, { p: Points; n?: number | null; m?: number | null; f?: number | null; note?: string }>;
  /** Violent and property crime rates in 2025. */
  states: Record<string, [number, number]>;
  us: { violent: Points; property: Points };
}
const SOURCES = {
  un: ["UN Office on Drugs and Crime", "https://dataunodc.un.org/dp-intentional-homicide-victims"],
  fbi: ["FBI", "https://cde.ucr.cjis.gov"],
} as const;
const US_RATE = [327.6, 1534.8];
const rate = (v: number) => formatValue(v, "rate");
const load = () => getJson(paths.crime) as Promise<CrimeFile>;

function Source({ id, note }: { id: keyof typeof SOURCES; note?: string }) {
  return (
    <p className="mt-1 text-xs text-mute">
      <a href={SOURCES[id][1]} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{SOURCES[id][0]}</a>{note}
    </p>
  );
}

function RateChart({ place, title, name, points, badge, source, note }: { place: string; title: string; name: string; points: Points; badge?: React.ReactNode; source: keyof typeof SOURCES; note?: string }) {
  const [year, setYear] = useState<number | null>(null);
  const shown = points.find(([y]) => y === year) ?? points.at(-1)!;
  return (
    <div className="mb-4.5">
      <div className="flex justify-between gap-2 text-[13px] text-mute">
        <span>{title}</span><span className={`tabular-nums ${year != null ? "font-bold text-ink" : ""}`}>{shown[0]}</span>
      </div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[26px] leading-tight font-bold tracking-tight tabular-nums">{rate(shown[1])}<span className="text-xs font-normal tracking-normal text-mute"> per 100,000 people</span></p>
        {year == null && badge}
      </div>
      {points.length > 1 && <Chart lines={[{ name, color: "#6aaeff", points }]} format={rate} height={100} onScrub={setYear}
        save={{ title: `${place}: ${title}`, subtitle: `Per 100,000 people${note ?? ""}`, freeOnly: source === "un", sources: [cite(SOURCES[source][0], points.map((p) => p[0]))] }} />}
      <Source id={source} note={note} />
    </div>
  );
}

export function CrimeSection({ place }: { place: Country }) {
  const { data, failed, retry } = useCountryData(place.iso3, load);
  const box = "px-4 py-3 text-[13.5px] leading-snug";
  if (failed) return <p className={box}>Crime figures did not load. <button type="button" onClick={retry} className="underline">Try again</button></p>;
  if (!data) return <p className={`${box} text-mute`}>Loading</p>;

  if (place.kind === "state") {
    const mine = data.states[place.iso3];
    if (!mine) return <p className={`${box} text-mute`}>No data</p>;
    return (
      <div className={box}>
        <p className="mb-3 text-xs text-mute">Reported crimes per 100,000 people, 2025</p>
        {([["Violent crime", "Homicide, rape, robbery and aggravated assault"], ["Property crime", "Burglary, theft and vehicle theft"]] as const).map(([label, covers], i) => {
          const top = Math.max(mine[i], US_RATE[i]);
          const rank = Object.values(data.states).filter((s) => s[i] > mine[i]).length + 1;
          return (
            <div key={label} className="mb-4.5">
              <div className="flex items-baseline justify-between gap-2"><b>{label}</b><span className="text-xs text-gold">#{rank} highest of 51</span></div>
              <p className="mb-2 text-xs text-mute">{covers}</p>
              {([[place.name, mine[i], "#6aaeff"], ["United States", US_RATE[i], "#5b6b85"]] as const).map(([name, v, color]) => (
                <div key={name} className="mb-1.5">
                  <div className="flex justify-between tabular-nums"><span>{name}</span><b>{rate(v)}</b></div>
                  <div className="mt-0.5 h-1.5 rounded-full" style={{ width: `${(v / top) * 100}%`, background: color }} />
                </div>
              ))}
            </div>
          );
        })}
        <Source id="fbi" note=", Crime in the United States 2025. Counts only crimes reported to police. Rank includes DC." />
        <div className="mt-3"><Scores place={place} /></div>
      </div>
    );
  }

  const c = data.countries[place.iso3];
  if (!c) return <div className={box}><p className="mb-3 text-mute">Homicide rate: No data. The UN has no figure for this place.</p><Scores place={place} /></div>;
  const last = c.p.at(-1)!;
  const recent = Object.values(data.countries).map((x) => x.p.at(-1)!).filter(([y]) => y >= 2020);
  const row = "flex justify-between gap-3 border-t border-line py-2.5";
  return (
    <div className={box}>
      <RateChart place={place.name} title="Homicide rate" name={place.name} points={c.p} source="un" note={c.note ? `. ${c.note}` : ""}
        badge={last[0] >= 2020 && <span className="shrink-0 rounded-md bg-gold/12 px-2 py-1 text-xs font-medium text-gold" title="Among places with a figure from 2020 or later">#{recent.filter(([, v]) => v > last[1]).length + 1} highest of {recent.length}</span>} />
      {c.n != null && <div className={row}><span>Victims, {last[0]}</span><b className="tabular-nums">{c.n.toLocaleString("en-US")}</b></div>}
      {c.m != null && c.f != null && <div className={row}><span>Men and women, {last[0]}<span className="block text-xs text-mute">Rate per 100,000 of each</span></span><b className="tabular-nums">{rate(c.m)} / {rate(c.f)}</b></div>}
      {place.iso3 === "USA" && (
        <div className="border-t border-line pt-3">
          <RateChart place={place.name} title="Violent crime, reported" name="Violent crime" points={data.us.violent} source="fbi" note=", based on police agencies that reported" />
          <RateChart place={place.name} title="Property crime, reported" name="Property crime" points={data.us.property} source="fbi" note=", based on police agencies that reported" />
        </div>
      )}
      <Scores place={place} />
      <p className="border-t border-line pt-2.5 text-xs text-mute">{place.iso3 === "USA" ? "Pick a state to see its violent and property crime." : "Only homicide is shown, because countries define and record other crimes too differently to compare."}</p>
    </div>
  );
}
