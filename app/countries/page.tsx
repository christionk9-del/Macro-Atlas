import { Links, Part, Shell } from "@/components/pages/Shell";
import { COUNTRIES, seo } from "@/lib/pages";
import { pageOf } from "@/lib/site";

export const metadata = seo("/countries", "Every country's economy: GDP, inflation and population",
  `Economic profiles of ${COUNTRIES.length} countries and territories by region, with GDP, inflation, jobs, trade, population and a short history of each.`);

export default function Page() {
  const regions = [...new Set(COUNTRIES.map((c) => c.region))].sort((a, b) => a.localeCompare(b, "en"));
  return (
    <Shell title="Countries and territories" trail={[["/countries", "Countries"]]} lead={<p>{COUNTRIES.length} places, by region. Each page has its economy, trade, people and history.</p>} globe="/">
      {regions.map((r) => <Part key={r} title={r}><Links items={COUNTRIES.filter((c) => c.region === r).map((c) => ({ href: pageOf(c), label: c.name }))} /></Part>)}
    </Shell>
  );
}
