import type { Kind } from "@/lib/countries";
import { formatValue, metricsFor, sourceOf, type Metric } from "@/lib/metrics";
import { figures, MEANING, ranked, YEAR } from "@/lib/pages";
import { pageOf, rankingOf } from "@/lib/site";
import { link, Links, Part, Shell, Source } from "./Shell";

export const rankingTitle = (m: Metric, kind: Kind) => (kind === "state" ? `${m.label} by US state` : `${m.label} by country`);

export async function RankingPage({ metric, kind }: { metric: Metric; kind: Kind }) {
  const series = await figures(metric.id);
  const rows = ranked(series, metric, kind);
  const show = (i: number) => `${rows[i].place.name} (${formatValue(rows[i].point.value, metric.format)}, ${rows[i].point.year})`;
  const sources = [...new Map(rows.map((r) => sourceOf(series, r.place.iso3)).filter((s) => !!s).map((s) => [s.name, s])).values()];
  const low = metric.goodWhen === "low";
  const other: Kind = kind === "state" ? "country" : "state";
  const title = rankingTitle(metric, kind);
  return (
    <Shell title={title} globe={`/?${kind === "state" ? "area=us&" : ""}map=${metric.id}&rank=${metric.id}`}
      trail={[["/rankings", "Rankings"], [rankingOf(metric.id, kind), title]]}
      lead={<>
        <p>{MEANING[metric.id]}</p>
        {rows.length > 5 && <p className="mt-3">{low ? "Lowest" : "Highest"}: {show(0)}, {show(1)} and {show(2)}. {low ? "Highest" : "Lowest"}: {show(rows.length - 1)}.</p>}
      </>}>
      <Part title={`${rows.length} ${kind === "state" ? "states and DC" : "countries and territories"}, ${low ? "lowest" : "highest"} first`}>
        <p className="mb-3 text-[13px] text-mute">{series.latest ? "The latest figure" : `The latest figure up to ${YEAR}`}, and at most three years older. Source: {sources.map((s, i) => <span key={s.name}>{i > 0 && ", "}<Source {...s} /></span>)}{series.saved && `, saved ${series.saved}`}.</p>
        <table className="w-full max-w-2xl text-left text-[14.5px]">
          <thead><tr className="text-[13px] text-mute"><th className="w-12 py-2 font-normal">Rank</th><th className="py-2 font-normal">{kind === "state" ? "State" : "Country"}</th><th className="py-2 text-right font-normal">{metric.label}</th><th className="w-16 py-2 text-right font-normal">Year</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const s = sourceOf(series, r.place.iso3);
              return (
                <tr key={r.place.iso3} className="border-t border-line">
                  <td className="py-2 text-mute tabular-nums">{r.rank}</td>
                  <th className="py-2 font-normal"><a href={pageOf(r.place)} className={link}>{r.place.name}</a>{sources.length > 1 && s !== series.country && s && <span className="ml-2 text-xs text-mute">{s.name}</span>}</th>
                  <td className="py-2 text-right font-semibold tabular-nums">{formatValue(r.point.value, metric.format)}</td>
                  <td className="py-2 text-right text-mute tabular-nums">{r.point.year}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Part>
      <Part title="More rankings">
        <Links items={[
          ...metricsFor(kind).filter((m) => m !== metric).map((m) => ({ href: rankingOf(m.id, kind), label: rankingTitle(m, kind) })),
          ...metricsFor(other).filter((m) => m === metric).map((m) => ({ href: rankingOf(m.id, other), label: rankingTitle(m, other) })),
        ]} />
      </Part>
    </Shell>
  );
}
