import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageChart } from "@/components/pages/PageChart";
import { Links, Part, Shell, Source } from "@/components/pages/Shell";
import housing from "@/lib/data/housing.json";
import { ERA_COLORS, LEVELS, lineOf, readings, signed, years, type Housing } from "@/lib/eras";
import { formatValue, metricById, sourceOf } from "@/lib/metrics";
import { byId, figures, seo } from "@/lib/pages";
import { QUESTIONS, slugOfQuestion } from "@/lib/questions";
import { pageOf } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };
const ERAS = QUESTIONS.filter((q) => "eras" in q);
const HOUSES = housing as unknown as Housing;
const find = (slug: string) => ERAS.find((q) => slugOfQuestion(q) === slug);
export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => ERAS.map((q) => ({ slug: slugOfQuestion(q) }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = find((await params).slug);
  return q ? seo(`/questions/${slugOfQuestion(q)}`, `${q.ask} The data, year by year`, `${q.note} See the chart, the peaks and every yearly figure with its source.`) : {};
}

export default async function Page({ params }: Props) {
  const q = find((await params).slug);
  if (!q) notFound();
  const { measure, span } = q.eras;
  const sides = q.eras.sides.map(([id, start]) => ({ place: byId(id), start }));
  const house = measure.startsWith("house-");
  const series = house ? null : await figures(measure);
  const level = LEVELS.has(measure);
  const metric = metricById(measure);
  const format = (v: number) => (level ? signed(v) : formatValue(v, metric!.format));
  const label = house ? "House prices, after inflation" : metric!.label;
  const lines = sides.map((s) => lineOf(s, series ? series.values[s.place.iso3] : HOUSES.countries[s.place.iso3]?.real, level, span, `${s.place.name} from ${s.start}`, false));
  const sources = series ? [...new Map(sides.map((s) => sourceOf(series, s.place.iso3)!).map((s) => [s.name, s])).values()] : [{ name: "Bank for International Settlements", url: "https://data.bis.org/topics/RPP" }];
  const saved = series ? series.saved : HOUSES_SAVED;
  const ends = house ? [...new Set(sides.flatMap((s) => HOUSES.countries[s.place.iso3]?.at ? [`${s.place.name}, ${HOUSES.countries[s.place.iso3].at}`] : []))] : [];
  return (
    <Shell title={q.ask} trail={[["/compare", "Compare"], [`/questions/${slugOfQuestion(q)}`, q.ask]]} globe={`/?ask=${q.id}`} lead={<p>{q.note}</p>}>
      <Part title="What the numbers say">
        <ul className="max-w-[68ch] space-y-2 text-[15.5px] leading-relaxed">{readings(lines, level, format).map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="mt-3 max-w-[68ch] text-[13px] text-mute">Two lines that look alike can still part ways.</p>
      </Part>
      <Part title={level ? `${label}: change since the start` : label}>
        <PageChart since height={240} format={level ? "change" : metric!.format} lines={lines.map((l, i) => ({ name: l.label, color: ERA_COLORS[i], points: l.points }))} />
        <p className="mt-2 text-xs text-mute">Source: {sources.map((s, i) => <span key={s.name}>{i > 0 && ", "}<Source {...s} /></span>)}{saved && `, saved ${saved}`}.{ends.length > 0 && ` Latest quarter: ${ends.join("; ")}.`}</p>
      </Part>
      <Part title="Year by year">
        <table className="w-full max-w-2xl text-left text-[14.5px]">
          <thead><tr className="text-[13px] text-mute"><th className="py-2 font-normal">Distance</th>{lines.map((l) => <th key={l.label} className="py-2 pl-2 text-right font-normal">{l.label}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: span + 1 }, (_, x) => (
              <tr key={x} className="border-t border-line">
                <th className="py-1.5 font-normal text-mute">{x ? years(x) : "Start"}</th>
                {lines.map((l) => { const p = l.points.find((v) => v[0] === x); return <td key={l.label} className="py-1.5 pl-2 text-right tabular-nums">{p ? <><b className="font-semibold">{format(p[1])}</b> <span className="text-xs text-mute">{l.side.start + x}</span></> : <span className="text-mute">No data</span>}</td>; })}
              </tr>
            ))}
          </tbody>
        </table>
      </Part>
      <Part title="Read next"><Links items={[
        ...[...new Set(sides.map((s) => s.place))].map((p) => ({ href: pageOf(p), label: `${p.name} economy` })),
        ...ERAS.filter((x) => x !== q).map((x) => ({ href: `/questions/${slugOfQuestion(x)}`, label: x.ask })),
      ]} /></Part>
    </Shell>
  );
}
const HOUSES_SAVED = housing.saved;
