import { Links, Part, Shell } from "@/components/pages/Shell";
import { COMPARISONS, seo } from "@/lib/pages";
import { QUESTIONS, slugOfQuestion } from "@/lib/questions";

export const metadata = seo("/compare", "Compare economies: countries and US states side by side",
  "Countries and US states compared on GDP, GDP per capita, growth, inflation, unemployment and population, plus eras lined up, such as Japan in 1980 and China in 2010.");

export default function Page() {
  const pairs = (kind: string) => COMPARISONS.filter((c) => c.a.kind === kind).map((c) => ({ href: `/compare/${c.slug}`, label: `${c.a.name} vs ${c.b.name}` }));
  return (
    <Shell title="Compare economies" trail={[["/compare", "Compare"]]} lead={<p>Pick a pair, or a question that lines up two eras. To compare any other places, open Compare on the globe.</p>} globe="/?compare=USA,CHN">
      <Part title="Then and now"><Links items={QUESTIONS.filter((q) => "eras" in q).map((q) => ({ href: `/questions/${slugOfQuestion(q)}`, label: q.ask }))} /></Part>
      <Part title="Countries"><Links items={pairs("country")} /></Part>
      <Part title="US states"><Links items={pairs("state")} /></Part>
    </Shell>
  );
}
