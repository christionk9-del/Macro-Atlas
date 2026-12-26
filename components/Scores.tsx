"use client";

import type { Country } from "@/lib/countries";
import { metricById, pointAt, sourceOf } from "@/lib/metrics";
import { useSeries } from "@/lib/useSeries";

const NOW = 2025;
const SCORES = [
  ["rule-of-law", "Rule of law and policing", "Trust in the police, courts and contracts, and the chance of crime"],
  ["corruption", "Control of corruption", "Higher means less corruption"],
] as const;

/** The World Bank's two 0 to 100 scores, with a rank among countries. */
export function Scores({ place }: { place: Country }) {
  if (place.kind === "state") return <p className="border-t border-line pt-3 text-xs text-mute">Rule of law and corruption scores: No data for single states. See the United States for the national scores.</p>;
  return <div className="border-t border-line pt-3">{SCORES.map(([id, label, covers]) => <Score key={id} id={id} label={label} covers={covers} place={place} />)}</div>;
}

function Score({ id, label, covers, place }: { id: string; label: string; covers: string; place: Country }) {
  const series = useSeries(id);
  const p = pointAt(series ?? undefined, place.iso3, NOW);
  const source = series && sourceOf(series, place.iso3);
  const others = series ? Object.keys(series.values).flatMap((k) => pointAt(series, k, NOW)?.value ?? []) : [];
  return (
    <div className="mb-4">
      <div className="flex items-baseline justify-between gap-2"><b>{label}</b>{p && <span className="text-xs text-gold">#{others.filter((v) => v > p.value).length + 1} highest of {others.length}</span>}</div>
      <p className="text-xs text-mute">{covers}</p>
      {p ? (
        <>
          <p className="mt-1 text-[22px] leading-tight font-bold tracking-tight tabular-nums">{p.value.toFixed(1)}<span className="text-xs font-normal tracking-normal text-mute"> out of 100, {p.year}</span></p>
          <div className="mt-1.5 h-1.5 rounded-full bg-white/8" aria-hidden="true"><div className="h-full rounded-full bg-signal" style={{ width: `${p.value}%` }} /></div>
          {source && <p className="mt-1 text-xs text-mute"><a href={source.url} target="_blank" rel="noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-ink">{metricById(id)?.about ? "World Bank, Worldwide Governance Indicators" : source.name}</a>. Built from surveys and expert ratings.</p>}
        </>
      ) : <p className="mt-1 text-mute">{series === undefined ? "Loading" : series === null ? "The score did not load." : "No data"}</p>}
    </div>
  );
}
