import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageChart } from "@/components/pages/PageChart";
import { link, Links, Part, Shell, Source } from "@/components/pages/Shell";
import { ERA_COLORS } from "@/lib/eras";
import { formatValue } from "@/lib/metrics";
import { capital, COMPARISONS, inText, measuresOf, seo } from "@/lib/pages";
import { pageOf, rankingOf } from "@/lib/site";

type Props = { params: Promise<{ pair: string }> };
export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => COMPARISONS.map((c) => ({ pair: c.slug }));
const find = (slug: string) => COMPARISONS.find((c) => c.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = find((await params).pair);
  if (!c) return {};
  return seo(`/compare/${c.slug}`, `${c.a.name} vs ${c.b.name} economy compared`,
    `${c.a.name} and ${c.b.name} side by side: GDP, GDP per capita, growth, unemployment, population and more, with charts since 1990 and the source and year of every figure.`);
}

export default async function Page({ params }: Props) {
  const c = find((await params).pair);
  if (!c) notFound();
  const sides = [c.a, c.b];
  const [a, b] = await Promise.all(sides.map(measuresOf));
  const both = a.map((m, i) => ({ metric: m.metric, series: m.series, cells: [m, b[i]] }));
  const say = (id: string, says: (more: string, less: string, x: string, y: string) => string) => {
    const m = both.find((x) => x.metric.id === id);
    const [x, y] = m?.cells ?? [];
    if (!m || !x?.row || !y?.row || !x.source || x.row.point.value === y.row.point.value) return null;
    const show = (v: typeof x) => `${formatValue(v.row!.point.value, m.metric.format)}, ${v.row!.point.year}`;
    const first = x.row.point.value > y.row.point.value;
    const from = x.source.name === y.source?.name ? x.source.name : `${x.source.name}; ${y.source?.name}`;
    return `${says(...(first ? [inText(c.a), inText(c.b), show(x), show(y)] : [inText(c.b), inText(c.a), show(y), show(x)]) as [string, string, string, string])}. Source: ${from}.`;
  };
  const lines = [
    say("gdp", (more, less, x, y) => `${capital(more)} has a larger economy (${x}) than ${less} (${y})`),
    say("gdp-per-capita", (more, less, x, y) => `GDP per person is higher in ${more} (${x}) than in ${less} (${y})`),
    say("population", (more, less, x, y) => `${capital(more)} has more people (${x}) than ${less} (${y})`),
  ].filter((t) => !!t);
  const charts = both.filter((m) => ["gdp", "gdp-per-capita", "population", "inflation"].includes(m.metric.id)).flatMap((m) => {
    const drawn = sides.map((s, i) => ({ name: s.name, color: ERA_COLORS[i], points: (m.series.values[s.iso3] ?? []).filter(([y]) => y >= 1990) })).filter((l) => l.points.length > 1);
    return drawn.length ? [{ ...m, drawn }] : [];
  });
  const title = `${c.a.name} vs ${c.b.name}`;
  return (
    <Shell title={`${title} economy`} trail={[["/compare", "Compare"], [`/compare/${c.slug}`, title]]} globe={`/?compare=${c.a.iso3},${c.b.iso3}`} lead={<p>{lines.join(" ")}</p>}>
      <Part title="Side by side">
        <table className="w-full text-left text-[14.5px]">
          <thead><tr><th className="py-2 pr-2 text-[13px] font-normal text-mute">Measure</th>{sides.map((s) => <th key={s.iso3} className="py-2 pl-2 text-right font-semibold"><a href={pageOf(s)} className={link}>{s.name}</a></th>)}</tr></thead>
          <tbody>
            {both.map((m) => (
              <tr key={m.metric.id} className="border-t border-line align-top">
                <th className="py-2.5 pr-2 font-normal"><a href={rankingOf(m.metric.id, c.a.kind)} className={link}>{m.metric.label}</a></th>
                {m.cells.map((x, i) => <td key={i} className="py-2.5 pl-2 text-right tabular-nums">{x.row ? <><b className="font-semibold">{formatValue(x.row.point.value, m.metric.format)}</b><span className="block text-xs text-mute">{x.row.point.year}, {x.source && <Source {...x.source} />}</span></> : <span className="text-mute">No data</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Part>
      <Part title="Since 1990">
        <div className="grid gap-x-10 gap-y-8 md:grid-cols-2">
          {charts.map((m) => (
            <div key={m.metric.id}>
              <h3 className="mb-1 text-[15px] font-semibold">{m.metric.label}</h3>
              <PageChart lines={m.drawn} format={m.metric.format} />
              <p className="mt-1.5 text-xs text-mute">{m.cells[0].source && <Source {...m.cells[0].source} saved={m.series.saved} />}{m.cells[1].source && m.cells[1].source.name !== m.cells[0].source?.name && <>, <Source {...m.cells[1].source} /></>}</p>
            </div>
          ))}
        </div>
      </Part>
      <Part title="More comparisons"><Links items={COMPARISONS.filter((x) => x !== c && [x.a, x.b].some((p) => sides.includes(p))).map((x) => ({ href: `/compare/${x.slug}`, label: `${x.a.name} vs ${x.b.name}` }))} /></Part>
    </Shell>
  );
}
