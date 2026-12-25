import { Links, Part, Shell } from "@/components/pages/Shell";

export const metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <Shell title="There is no page here" trail={[]} lead={<p>The address may be mistyped, or the place may go by another name here.</p>} globe="/">
      <Part title="Look through"><Links items={[["/countries", "Countries"], ["/us", "US states"], ["/rankings", "Rankings"], ["/compare", "Compare"]].map(([href, label]) => ({ href, label }))} /></Part>
    </Shell>
  );
}
