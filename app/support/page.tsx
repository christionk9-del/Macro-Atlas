import Link from "next/link";
import { link, Part, Shell } from "@/components/pages/Shell";
import { seo } from "@/lib/pages";

export const metadata = seo("/support", "Support", "Help with Macro Atlas: phone alerts, missing figures, the globe, and how to get in touch.");

/** Only an address the owner chose to publish. */
const EMAIL = process.env.SUPPORT_EMAIL?.trim();
const HELP: [string, string][] = [
  ["Alerts do not arrive on my iPhone", "In Safari, tap Share, then Add to Home Screen. Open Macro Atlas from the new icon, tap the bell, and allow notifications. Prices are checked once a day."],
  ["A figure says No data", "We have no official figure for that place or year. We never estimate a missing number."],
  ["A figure looks wrong", "Check the source and year shown beside it. If the source says something else, tell us the place, the figure and the link."],
  ["The globe is slow or blank", "Close other tabs and reload. The globe needs a browser with 3D graphics (WebGL) turned on. The country and ranking pages work without it."],
  ["Can Macro Atlas tell me what to buy?", "No. It is for learning, and nothing here is investment advice."],
];

export default function Page() {
  return (
    <Shell title="Support" trail={[["/support", "Support"]]} lead={<p>Common questions, and how to reach us.</p>}>
      <Part title="Get in touch">
        {EMAIL
          ? <p className="text-[15px]">Email <a className={link} href={`mailto:${EMAIL}`}>{EMAIL}</a>.</p>
          : <p className="max-w-2xl text-[15px] leading-relaxed">Open a message on <a className={link} href="https://github.com/christionk9-del/Macro-Atlas/issues" target="_blank" rel="noreferrer">our GitHub page</a>. It is public, so leave out private details.</p>}
      </Part>
      <Part title="Common questions">
        <dl className="max-w-2xl space-y-4 text-[15px] leading-relaxed">{HELP.map(([q, a]) => <div key={q}><dt className="font-semibold">{q}</dt><dd className="text-mute">{a}</dd></div>)}</dl>
      </Part>
      <p className="mt-8 text-[15px]"><Link className={link} href="/privacy">Privacy policy</Link></p>
    </Shell>
  );
}
