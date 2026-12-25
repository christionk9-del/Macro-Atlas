import { rankingTitle } from "@/components/pages/RankingPage";
import { Links, Part, Shell } from "@/components/pages/Shell";
import { metricsFor } from "@/lib/metrics";
import { seo } from "@/lib/pages";
import { rankingOf } from "@/lib/site";

export const metadata = seo("/rankings", "World and US state rankings: GDP, inflation, population",
  "Every country and US state ranked by GDP, GDP per capita, growth, inflation, unemployment, trade, crime, house prices and population, with sources and years.");

export default function Page() {
  return (
    <Shell title="Rankings" trail={[["/rankings", "Rankings"]]} lead={<p>Pick a measure to see every place in order, with the year and source of each figure.</p>} globe="/?map=gdp&rank=gdp">
      {([["country", "Countries"], ["state", "US states"]] as const).map(([kind, label]) => (
        <Part key={kind} title={label}><Links items={metricsFor(kind).map((m) => ({ href: rankingOf(m.id, kind), label: rankingTitle(m, kind) }))} /></Part>
      ))}
    </Shell>
  );
}
