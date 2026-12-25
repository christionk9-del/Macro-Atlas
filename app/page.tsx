import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Atlas } from "@/components/Atlas";
import { JsonLd } from "@/components/pages/Shell";
import { byId, COMPARISONS, COUNTRIES, seo } from "@/lib/pages";
import { QUESTIONS, slugOfQuestion } from "@/lib/questions";
import { pageOf, SITE } from "@/lib/site";

const TITLE = "World economy map: GDP, inflation and rankings";
const ABOUT = "Explore GDP, inflation, unemployment, population, house prices and history for every country and US state on an interactive 3D globe, with rankings and side-by-side comparisons.";
export const metadata = { ...seo("/", TITLE, ABOUT), title: { absolute: `${TITLE} | Macro Atlas` } };
export const dynamic = "force-static";

// The address changes with the file, so browsers can keep it for a year.
const stamped = (file: string) => `/${file}?v=${createHash("sha1").update(readFileSync(`public/${file}`)).digest("hex").slice(0, 8)}`;

export default function Page() {
  return (
    <>
      <link rel="stylesheet" href={stamped("extras.css")} precedence="default" />
      <Atlas intro={<Intro />} />
      {/* Markets, News and Alerts. It runs before the app starts, so it is not deferred. */}
      <script dangerouslySetInnerHTML={{ __html: 'window.MACRO_FILES={markets:"/data/markets.json",countries:"/data/countries.geojson",economy:"/api/economy"}' }} />
      {/* eslint-disable-next-line @next/next/no-sync-scripts */}
      <script src={stamped("extras.js")} />
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "WebApplication", name: "Macro Atlas", url: SITE, description: ABOUT,
        applicationCategory: "EducationalApplication", operatingSystem: "Any", browserRequirements: "Needs WebGL", isAccessibleForFree: true,
      }} />
    </>
  );
}

/** What visitors read while the globe loads, and what stays if their browser cannot draw it. */
function Intro() {
  const link = "underline decoration-white/35 underline-offset-2 hover:decoration-ink";
  const places = ["USA", "CHN", "DEU", "JPN", "IND", "GBR", "FRA", "BRA", "US-CA", "US-TX", "US-NY", "US-FL"].map(byId);
  return (
    <div className="absolute inset-x-0 top-14 bottom-36 z-5 overflow-y-auto px-5 max-md:pr-16">
      <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center py-6 text-[15px] leading-relaxed text-ink/90">
        <h1 className="text-2xl font-bold tracking-tight text-balance text-ink">The world economy on a 3D globe</h1>
        <p className="mt-2">GDP, inflation, jobs, trade, house prices, people and history for {COUNTRIES.length} countries and territories and every US state. Each figure shows its source and year.</p>
        <p className="mt-3">Read about <a className={link} href="/countries">every country</a> or <a className={link} href="/us">US state</a>, see the <a className={link} href="/rankings">rankings</a>, or <a className={link} href="/compare">compare economies</a>.</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {places.map((p) => <li key={p.iso3}><a className={link} href={pageOf(p)}>{p.name}</a></li>)}
          {QUESTIONS.map((q) => <li key={q.id}><a className={link} href={"eras" in q ? `/questions/${slugOfQuestion(q)}` : `/compare/${COMPARISONS[0].slug}`}>{q.ask}</a></li>)}
        </ul>
        <p className="mt-4 text-sm text-mute">Loading the globe</p>
      </div>
    </div>
  );
}
