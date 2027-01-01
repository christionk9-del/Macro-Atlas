import type { EconomyFacts, Fact } from "@/lib/adapters/types";
import economy from "@/lib/data/economy.json";
import people from "@/lib/data/demographics.json";
import past from "@/lib/data/history.json";
import { SOURCES, type DemographicsFile, type Figure, type SourceId } from "@/lib/demographics";
import { fromFile, wikipediaUrl, type HistoryRecord } from "@/lib/history";
import { formatValue } from "@/lib/metrics";
import { COMPARISONS, inText, measuresOf, peersOf, type Measured, type Place } from "@/lib/pages";
import { globeOf, pageOf, rankingOf } from "@/lib/site";
import { PageChart } from "./PageChart";
import { link, Links, Part, Shell, Source } from "./Shell";

const FACTS = economy as unknown as Record<string, EconomyFacts>;
const PEOPLE = people as unknown as DemographicsFile;
const PAST = past as unknown as Record<string, HistoryRecord>;
const FACT_SOURCE: Record<Fact["s"], string> = { cia: "CIA World Factbook", calculated: "Calculated from the figures here", bea: "Bureau of Economic Analysis", census: "Census Bureau", bls: "Bureau of Labor Statistics", iso: "ISO 4217 currency list" };
const cited = (s: SourceId, y: number | null) => [s === "calculated" ? "Calculated" : SOURCES[s].name, y].filter(Boolean).join(", ");

const nth = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const SAYS = [["gdp", "Its GDP was", "largest"], ["gdp-per-capita", "GDP per person was", "highest"], ["inflation", "Inflation was", "lowest"],
  ["unemployment", "Unemployment was", "lowest"], ["population", "Its population was", "largest"]];

/** One sentence per measure: "Its GDP was $3.38T in 2025, the 7th largest of 208 (World Bank)." */
function summary(all: Measured[]): string[] {
  return SAYS.flatMap(([id, says, end]) => {
    const m = all.find((x) => x.metric.id === id);
    if (!m?.row || !m.source) return [];
    const { point, rank } = m.row;
    return `${says} ${formatValue(point.value, m.metric.format)} in ${point.year}, the ${rank > 1 ? `${nth(rank)} ` : ""}${end} of ${m.rows.length} (${m.source.name}).`;
  });
}

export async function PlacePage({ place }: { place: Place }) {
  const all = await measuresOf(place);
  const get = (id: string) => all.find((m) => m.metric.id === id);
  const state = place.kind === "state";
  const facts = FACTS[place.iso3];
  const p = PEOPLE[place.iso3];
  const h = PAST[place.iso3] && fromFile(PAST[place.iso3]);
  const name = inText(place);
  const charts = (state ? ["gdp", "gdp-per-capita"] : ["gdp", "gdp-per-capita", "inflation"]).flatMap((id) => {
    const m = get(id);
    const points = (m?.series.values[place.iso3] ?? []).filter(([y]) => y >= 1990);
    return m?.source && points.length > 1 ? [{ m, points, source: m.source }] : [];
  });
  const gdp = get("gdp");
  const at = gdp?.rows.findIndex((r) => r.place === place) ?? -1;
  const near = gdp && at >= 0 ? gdp.rows.slice(Math.max(0, at - 4), at + 5).filter((r) => r.place !== place) : [];
  const region = peersOf(place.kind).filter((x) => x.region === place.region && x !== place);
  const pairs = COMPARISONS.filter((c) => c.a === place || c.b === place);
  const num = (f: Figure | undefined, show: (v: number) => string) => (f && (f.t || f.v != null) ? { text: f.t ?? show(f.v!), from: cited(f.s, f.y) } : null);
  const one = (unit = "") => (v: number) => `${v.toFixed(1)}${unit}`;
  const rows: [string, { text: string; from: string } | null][] = p ? [
    ["Median age", num(p.medianAge, one(" years"))], ["Life expectancy", num(p.life, one(" years"))], ["Children per woman", num(p.fertility, one())],
    ["Living in cities", num(p.urban, one("%"))],
    ...([["Languages", p.languages], ["Religions", p.religions]] as const).map(([label, g]): [string, { text: string; from: string } | null] =>
      [label, g && (g.items?.length || g.text) ? { text: g.items?.map((i) => `${i.n} ${i.p}`).join(", ") ?? g.text!, from: cited(g.s, g.y) } : null]),
    ["Largest cities", p.cities?.length ? { text: p.cities.map((c) => `${c.n} (${c.p.toLocaleString("en-US")}, ${cited(c.s, c.y)})`).join("; "), from: "" } : null],
  ] : [];
  const topics = facts ? ([["overview", "Overview"], ["prices", "Prices"], ["labor", "Work"], ["trade", "Trade"], ["government", "Government budget"]] as const).filter(([id]) => facts[id]?.length) : [];
  const says = summary(all);

  return (
    <Shell title={`${place.name} economy`} globe={globeOf(place)}
      trail={[state ? ["/us", "US states"] : ["/countries", "Countries"], [pageOf(place), place.name]]}
      lead={<p>{place.capital && `The capital of ${name} is ${place.capital}. `}{says.length ? says.join(" ") : `There is little published data for ${name}.`}</p>}>

      <Part title="Key figures">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[14.5px]">
            <thead><tr className="text-[13px] text-mute"><th className="py-2 pr-3 font-normal">Measure</th><th className="px-3 py-2 text-right font-normal">Figure</th><th className="px-3 py-2 text-right font-normal">Rank</th><th className="py-2 pl-3 font-normal max-sm:hidden">Source</th></tr></thead>
            <tbody>
              {all.map(({ metric, row, rows, source, series }) => (
                <tr key={metric.id} className="border-t border-line align-top">
                  <th className="py-2.5 pr-3 font-normal"><a href={rankingOf(metric.id, place.kind)} className={link}>{metric.label}</a>
                    {row && source && <span className="mt-0.5 block text-xs text-mute sm:hidden"><Source {...source} saved={series.saved} /></span>}</th>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{row ? <><b className="font-semibold">{formatValue(row.point.value, metric.format)}</b> <span className="text-xs text-mute max-sm:block">{row.point.year}</span></> : <span className="text-mute">No data</span>}</td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap text-mute tabular-nums">{row && `${row.rank} of ${rows.length}`}</td>
                  <td className="py-2.5 pl-3 text-[13px] text-mute max-sm:hidden">{row && source && <Source {...source} saved={series.saved} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-mute">Rank 1 is the highest, except for inflation, unemployment and crime, where it is the lowest.</p>
      </Part>

      {charts.length > 0 && (
        <Part title="Since 1990">
          <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
            {charts.map(({ m, points, source }) => (
              <div key={m.metric.id}>
                <h3 className="mb-1 text-[15px] font-semibold">{m.metric.label}</h3>
                <PageChart lines={[{ name: place.name, color: "#6aaeff", points }]} format={m.metric.format} />
                <p className="mt-1.5 text-xs text-mute"><Source {...source} saved={m.series.saved} /></p>
              </div>
            ))}
          </div>
        </Part>
      )}

      {topics.map(([id, label]) => (
        <Part key={id} title={label}>
          <Facts rows={facts[id].map((f) => [f.l, { text: f.t, from: `${FACT_SOURCE[f.s]}${f.y ? `, ${f.y}` : ""}` }])} />
        </Part>
      ))}
      {rows.some(([, v]) => v) && <Part title="People"><Facts rows={rows} /></Part>}

      {h && h.summary.length > 0 && (
        <Part title="History">
          <div className="max-w-[68ch] space-y-3 text-[15px] leading-relaxed text-ink/90">
            {h.summary.slice(0, 2).map((t) => <p key={t}>{t}</p>)}
          </div>
          {h.timeline.length > 0 && <dl className="mt-5 max-w-[76ch] text-[14.5px]">{h.timeline.slice(0, 10).map((e, i) => <div key={i} className="grid grid-cols-[5.5rem_1fr] gap-3 border-t border-line py-2.5"><dt className="font-semibold tabular-nums">{e.when}</dt><dd className="text-ink/85">{e.text}</dd></div>)}</dl>}
          <p className="mt-3 text-xs text-mute"><Source name={h.source.name} url={h.source.url} />, {h.source.note}. {!h.own && <>Read more: <a className={link} href={wikipediaUrl(h.wikipedia)} target="_blank" rel="noreferrer">{h.wikipedia}</a> on Wikipedia.</>}</p>
        </Part>
      )}

      {pairs.length > 0 && <Part title={`Compare ${place.name}`}><Links items={pairs.map((c) => ({ href: `/compare/${c.slug}`, label: `${c.a.name} vs ${c.b.name}` }))} /></Part>}
      {near.length > 0 && <Part title="Economies of a similar size"><Links items={near.map((r) => ({ href: pageOf(r.place), label: r.place.name }))} /></Part>}
      {region.length > 0 && <Part title={state ? `More states in the ${place.region}` : `More in ${place.region}`}><Links items={region.map((x) => ({ href: pageOf(x), label: x.name }))} /></Part>}
    </Shell>
  );
}

function Facts({ rows }: { rows: [string, { text: string; from: string } | null][] }) {
  return (
    <dl className="text-[14.5px]">
      {rows.map(([label, v]) => (
        <div key={label} className="grid gap-x-6 border-t border-line py-2.5 sm:grid-cols-[14rem_1fr]">
          <dt className="text-ink/80">{label}</dt>
          <dd>{v ? <><span className="font-medium">{v.text}</span>{v.from && <span className="ml-2 text-xs text-mute">{v.from}</span>}</> : <span className="text-mute">No data</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
