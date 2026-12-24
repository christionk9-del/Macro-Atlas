"use client";

import type { Country } from "@/lib/countries";
import {
  fromFile, SOURCES, wprUrl,
  type Ages, type City, type CountryDemographics, type DemographicsFile, type Figure, type Groups, type SourceId,
} from "@/lib/demographics";
import { IS_STATIC, paths } from "@/lib/paths";
import { getJson, useCountryData } from "@/lib/useCountryData";
import { More } from "./HistorySection";

const link = "underline decoration-white/40 underline-offset-2 hover:text-ink hover:decoration-ink";

async function load(iso3: string): Promise<CountryDemographics> {
  const body = await getJson(paths.demographics(iso3));
  return IS_STATIC ? fromFile(body as DemographicsFile, iso3) : (body as CountryDemographics);
}

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const fixed = (digits: number) => (n: number) => n.toFixed(digits).replace("-", "\u2212");
const percent = (n: number) => `${fixed(1)(n)}%`;

export function DemographicsSection({ country, part }: { country: Country; part: string }) {
  const { data, failed, retry } = useCountryData(country.iso3, load);
  return (
    <div className="px-4 pb-4 text-[13.5px] leading-snug text-ink/90">
      {failed ? (
        <p>Demographics did not load. <button type="button" onClick={retry} className={link}>Try again</button></p>
      ) : !data ? (
        <p className="text-mute">Loading</p>
      ) : (
        <Part data={data} part={part} state={country.kind === "state"} />
      )}
    </div>
  );
}

function Part({ data, part, state }: { data: CountryDemographics; part: string; state: boolean }) {
  if (part === "population") {
    return (
      <>
        {data.trend && data.trend.length > 2 && <Trend points={data.trend} source={state ? "Census Bureau" : "World Bank"} />}
        <dl>
          <Row label="Total" figure={data.population} format={whole} fallback={data.populationText} />
          <Row label="Growth in a year" figure={data.growth} format={fixed(2)} unit="%" />
          <Row label="Density" figure={data.density} format={(n) => (n < 10 ? fixed(1)(n) : whole(n))} unit=" per km²"
            credit={`Population divided by ${state ? "Census" : "CIA"} land area`} />
          <Row label={state ? "Rank" : "World rank"} text={data.rank && `${data.rank.place} of ${data.rank.of}`} credit={state ? "States and DC" : "Countries and territories on this map"} />
        </dl>
        <a className={`text-xs text-mute ${link}`} href={wprUrl(data.wpr)} target="_blank" rel="noreferrer">World Population Review</a>
      </>
    );
  }
  if (part === "age") {
    return (
      <>
        <dl><Row label="Median age" figure={data.medianAge} format={fixed(1)} unit=" years" /></dl>
        <AgeBar ages={data.ages} />
      </>
    );
  }
  if (part === "health") {
    return (
      <dl>
        <Row label="Life expectancy" figure={data.life} format={fixed(1)} unit=" years" />
        <Row label="Births per 1,000 people" figure={data.birth} format={fixed(1)} />
        <Row label="Deaths per 1,000 people" figure={data.death} format={fixed(1)} />
        {!state && <Row label="Children per woman" figure={data.fertility} format={fixed(2)} />}
      </dl>
    );
  }
  if (part === "society") {
    const urban = data.urban?.v;
    return (
      <>
        <h5 className="font-semibold">Urban and rural</h5>
        {urban == null ? <p className="mt-1 text-mute">No data</p> : (
          <>
            <Split parts={[{ label: "Urban", value: urban, color: "#8ff0ff" }, { label: "Rural", value: 100 - urban, color: "#5b7f63" }]} />
            <Credit s={data.urban!.s} y={data.urban!.y} />
          </>
        )}
        <GroupList title="Languages" groups={data.languages} />
        <GroupList title="Religions" groups={data.religions} />
        <GroupList title={state ? "Race and ethnicity" : "Ethnic groups"} groups={data.ethnic} />
      </>
    );
  }
  return <Cities cities={data.cities} />;
}

function Credit({ s, y, text }: { s: SourceId; y: number | null; text?: string }) {
  if (s === "calculated" || text) return <p className="text-xs text-mute">{text}{y ? `, ${y}` : ""}</p>;
  return (
    <p className="text-xs text-mute">
      <a className={link} href={SOURCES[s].url} target="_blank" rel="noreferrer">{SOURCES[s].name}</a>
      {y ? `, ${y}` : ""}
    </p>
  );
}

function Row({ label, figure, format, unit = "", text, fallback, credit }: {
  label: string; figure?: Figure; format?: (n: number) => string; unit?: string; text?: string; fallback?: string; credit?: string;
}) {
  const value = text ?? figure?.t ?? (figure?.v != null && format ? `${format(figure.v)}${unit}` : undefined);
  const long = (value?.length ?? 0) > 18;
  return (
    <div className={`mb-2.5 ${long || (!value && fallback) ? "" : "flex items-baseline justify-between gap-3"}`}>
      <dt>
        {label}
        {value && !long && <RowCredit figure={figure} credit={credit} />}
      </dt>
      <dd className={value ? `font-semibold tabular-nums ${long ? "" : "shrink-0 text-right text-[15px]"}` : "text-mute"}>
        {value ?? fallback ?? "No data"}
        {value && long && <span className="font-normal"><RowCredit figure={figure} credit={credit} /></span>}
      </dd>
    </div>
  );
}
function RowCredit({ figure, credit }: { figure?: Figure; credit?: string }) {
  return figure ? <Credit s={figure.s} y={figure.y} text={credit} /> : <Credit s="calculated" y={null} text={credit} />;
}

/** Population over time, drawn as a small line. */
function Trend({ points, source }: { points: [number, number][]; source: string }) {
  const [w, h] = [280, 54];
  const [x0, x1] = [points[0][0], points[points.length - 1][0]];
  const top = Math.max(...points.map(([, p]) => p));
  const at = ([year, p]: [number, number]) => `${(((year - x0) / (x1 - x0)) * w).toFixed(1)},${(h - 3 - (p / top) * (h - 8)).toFixed(1)}`;
  const line = points.map(at).join(" ");
  return (
    <figure className="mb-3">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-14 w-full" role="img"
        aria-label={`Population went from ${whole(points[0][1])} in ${x0} to ${whole(points[points.length - 1][1])} in ${x1}`}>
        <polygon points={`0,${h} ${line} ${w},${h}`} fill="#8ff0ff" opacity="0.14" />
        <polyline points={line} fill="none" stroke="#8ff0ff" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption className="flex justify-between border-t border-line pt-1 text-xs text-mute tabular-nums">
        <span>{x0}</span><span>{source}, scale starts at zero</span><span>{x1}</span>
      </figcaption>
    </figure>
  );
}

function Split({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  return (
    <div className="mt-1.5 mb-1.5">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
        {parts.filter((p) => p.value > 0).map((p) => <span key={p.label} style={{ width: `${p.value}%`, background: p.color }} />)}
      </div>
      <ul className="mt-1.5 space-y-0.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} aria-hidden="true" />
            <span className="flex-1">{p.label}</span>
            <span className="font-semibold tabular-nums">{percent(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AgeBar({ ages }: { ages?: Ages }) {
  return (
    <>
      <h5 className="font-semibold">Age groups</h5>
      {!ages ? <p className="mt-1 text-mute">No data</p> : (
        <>
          <Split parts={[
            { label: "0 to 14", value: ages.v[0], color: "#f0c05a" },
            { label: "15 to 64", value: ages.v[1], color: "#8ff0ff" },
            { label: "65 and over", value: ages.v[2], color: "#b58ad6" },
          ]} />
          <Credit s={ages.s} y={ages.y} />
        </>
      )}
    </>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function GroupList({ title, groups }: { title: string; groups?: Groups }) {
  return (
    <div className="mt-4">
      <h5 className="mb-1.5 font-semibold">{title}</h5>
      {!groups ? <p className="text-mute">No data</p> : (
        <>
          {groups.items ? (
            <More items={groups.items} first={5} empty="No data">
              {(item, i) => (
                <div key={i} className="mb-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span>{capital(item.n)}</span>
                    <span className="shrink-0 font-semibold tabular-nums">{item.p.replace(/^\./, "0.")}</span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-white/10" aria-hidden="true">
                    <div className="h-full rounded-full bg-signal/70" style={{ width: `${item.p.startsWith("<") ? 0 : Math.min(100, parseFloat(item.p))}%` }} />
                  </div>
                </div>
              )}
            </More>
          ) : (
            <p className="mb-1 whitespace-pre-line">{capital(groups.text ?? "")}</p>
          )}
          {groups.note && <p className="mb-1 text-xs text-mute">{capital(groups.note)}</p>}
          <Credit s={groups.s} y={groups.y} />
        </>
      )}
    </div>
  );
}

function Cities({ cities }: { cities: City[] }) {
  if (!cities.length) return <p className="text-mute">No data</p>;
  const mixed = cities.some((c) => c.s === "geonames");
  return (
    <>
      <ol>
        {cities.map((c) => (
          <li key={c.n} className="mb-2 flex items-baseline justify-between gap-3">
            <div>
              {c.n}{c.cap && <span className="text-mute"> (capital)</span>}
              <Credit s={c.s} y={c.y} />
            </div>
            <span className="shrink-0 text-[15px] font-semibold tabular-nums">{whole(c.p)}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-mute">
        {cities.some((c) => c.s === "cia") && "CIA figures count the whole urban area. "}
        {mixed && "GeoNames figures usually count the city alone and vary in date, so the order is approximate."}
      </p>
    </>
  );
}
