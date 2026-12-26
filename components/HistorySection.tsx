"use client";

import { useState } from "react";
import type { Country } from "@/lib/countries";
import { britannicaUrl, fromFile, wikipediaUrl, type CountryHistory, type HistoryRecord, type Source } from "@/lib/history";
import { IS_STATIC, paths } from "@/lib/paths";
import { getJson } from "@/lib/getJson";
import { useCountryData } from "@/lib/useCountryData";

const link = "text-ink underline decoration-white/40 underline-offset-2 hover:decoration-ink";

async function load(iso3: string): Promise<CountryHistory> {
  const body = await getJson(paths.history(iso3));
  return IS_STATIC ? fromFile((body as Record<string, HistoryRecord>)[iso3]) : (body as CountryHistory);
}

export function HistorySection({ country, part }: { country: Country; part: string }) {
  const { data, failed, retry } = useCountryData(country.iso3, load);
  return (
    <div className="px-4 pb-4 text-[13.5px] leading-relaxed text-ink/90">
      {failed ? (
        <p>
          History did not load.{" "}
          <button type="button" onClick={retry} className={link}>Try again</button>
        </p>
      ) : !data ? (
        <p className="text-mute">Loading</p>
      ) : part === "summary" ? (
        <>
          <More items={data.summary} first={2} empty="No data">
            {(p, i) => <p key={i} className="mb-2.5">{p}</p>}
          </More>
          {data.summary.length > 0 && <Credit source={data.summarySource} />}
        </>
      ) : part === "timeline" ? (
        <>
          <More items={data.timeline} first={6} empty="No data">
            {(e, i) => <Event key={i} when={e.when} text={e.text} />}
          </More>
          {data.timeline.length > 0 && <Credit source={data.source} />}
        </>
      ) : part === "conflicts" ? (
        <>
          <More items={data.conflicts} first={5} empty={data.summary.length ? "The source does not mention any." : "No data"}>
            {(e, i) => <Event key={i} when={e.when} text={e.text} />}
          </More>
          {data.summary.length > 0 && <Credit source={data.source} />}
        </>
      ) : part === "government" ? (
        <Government rows={[
          ["Government", data.government.type], ["Status", data.government.status], ["Capital", data.government.capital],
          [country.kind === "state" ? "Joined the Union" : "Independence", data.government.independence?.replace(" (statehood)", "")], ["Constitution", data.government.constitution],
          ["National holiday", data.government.holiday],
        ]} source={data.source} />
      ) : (
        <ul className="space-y-2">
          <li><a className={link} href={wikipediaUrl(data.wikipedia)} target="_blank" rel="noreferrer">{data.wikipedia} on Wikipedia</a></li>
          <li><a className={link} href={britannicaUrl(country)} target="_blank" rel="noreferrer">Search Britannica for {country.name}</a></li>
        </ul>
      )}
    </div>
  );
}

export function More<T>({ items, first, empty, children }: { items: T[]; first: number; empty: string; children: (item: T, i: number) => React.ReactNode }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="text-mute">{empty}</p>;
  // Hiding a single item behind a button would save nothing.
  const cut = !all && items.length > first + 1;
  return (
    <>
      {(cut ? items.slice(0, first) : items).map(children)}
      {cut && (
        <button type="button" onClick={() => setAll(true)} className="mb-2.5 rounded-md bg-white/10 px-3 py-1.5 text-[13px] hover:bg-white/15">
          Show {items.length - first} more
        </button>
      )}
    </>
  );
}

function Event({ when, text }: { when: string | null; text: string }) {
  return (
    <div className="mb-3 border-l border-white/20 pl-3">
      {when && <p className="font-semibold text-signal tabular-nums">{when}</p>}
      <p>{text}</p>
    </div>
  );
}

function Government({ rows, source }: { rows: [string, string | null | undefined][]; source: Source }) {
  const known = rows.filter(([, v]) => v);
  if (!known.length) return <p className="text-mute">No data</p>;
  return (
    <>
      <dl className="mb-2.5 space-y-2.5">
        {known.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-mute">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Credit source={source} />
    </>
  );
}

function Credit({ source }: { source: Source }) {
  return (
    <p className="text-xs text-mute">
      <a className={link} href={source.url} target="_blank" rel="noreferrer">{source.name}</a>, {source.note}
    </p>
  );
}
