import { rankingTitle } from "@/components/pages/RankingPage";
import { Links, Part, Shell } from "@/components/pages/Shell";
import { metricsFor } from "@/lib/metrics";
import { seo, STATES } from "@/lib/pages";
import { pageOf, rankingOf } from "@/lib/site";

export const metadata = seo("/us", "US state economies: GDP, jobs and population by state",
  "Economic profiles of the 50 US states and Washington, DC: GDP, GDP per capita, growth, unemployment, income, crime, house prices and population.");

export default function Page() {
  return (
    <Shell title="US states" trail={[["/us", "US states"]]} lead={<p>The 50 states and the District of Columbia, by region. Each page has its economy, people and history.</p>} globe="/?area=us">
      {[...new Set(STATES.map((s) => s.region))].sort().map((r) => <Part key={r} title={r}><Links items={STATES.filter((s) => s.region === r).map((s) => ({ href: pageOf(s), label: s.name }))} /></Part>)}
      <Part title="States ranked"><Links items={metricsFor("state").map((m) => ({ href: rankingOf(m.id, "state"), label: rankingTitle(m, "state") }))} /></Part>
    </Shell>
  );
}
