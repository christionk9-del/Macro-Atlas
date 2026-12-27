"use client";

import type { Country } from "@/lib/countries";
import { flagUrl, IS_STATIC } from "@/lib/paths";
import { pageOf } from "@/lib/site";
import { SECTIONS } from "@/lib/sections";
import { useEffect, useRef } from "react";
import { CrimeSection } from "./CrimeSection";
import { DemographicsSection } from "./DemographicsSection";
import { EconomicsSection } from "./EconomicsSection";
import { Fold } from "./Fold";
import { HistorySection } from "./HistorySection";
import { Icon, type IconName } from "./icons";
import { RealEstateSection } from "./RealEstateSection";
import { TrendBox } from "./TrendBox";

export function Flag({ country, className = "" }: { country: Country; className?: string }) {
  const src = country.iso2 && flagUrl(country.iso2);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`rounded-[3px] object-cover ring-1 ring-white/20 ${className}`} />;
}

interface Props {
  country: Country;
  peers: Country[];
  year: number;
  pinned: boolean;
  onPin: () => void;
  onClose: () => void;
  /** Adds the country to the practice trade. */
  onTrade?: () => void;
  /** The section that starts open. */
  open: string;
}

export function CountryPanel({ country, peers, year, pinned, onPin, onClose, onTrade, open }: Props) {
  const button = "grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/10";
  return (
    <div className="flex max-h-[inherit] flex-col">
      <header className="flex items-center gap-3 px-4 py-3.5">
        <Flag country={country} className="h-8 w-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-bold tracking-tight text-balance">{country.name}</h2>
          <p className="flex items-center gap-1 text-xs text-mute">
            {country.capital ? <><Icon name="pin" className="size-3.5" />{country.capital}</> : country.region}
          </p>
        </div>
        <button type="button" onClick={onPin} aria-pressed={pinned} aria-label={pinned ? "Let the panel follow the cursor" : `Keep ${country.name} open`}
          title={pinned ? "Pinned" : "Pin"} className={`${button} max-md:hidden ${pinned ? "text-gold" : "text-mute"}`}><Icon name="pin" className="size-[18px]" /></button>
        <button type="button" onClick={() => window.MacroExtras?.alerts(country)} aria-label={`Set an alert for ${country.name}`} title="Set an alert" className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-mute hover:bg-white/10 hover:text-ink"><Icon name="bell" className="size-[18px]" />Alert</button>
        <button type="button" onClick={onClose} aria-label="Close panel" className={`${button} text-mute hover:text-ink`}><Icon name="close" className="size-[18px]" /></button>
      </header>
      <div className="overflow-y-auto overscroll-contain">
        {SECTIONS.map((section) => (
          <Fold key={section.id} label={section.label} icon={section.id as IconName} startOpen={section.id === open}>
            {section.id === "economics" ? <EconomicsSection place={country} peers={peers} year={year} /> : section.id === "realestate" ? <RealEstateSection place={country} />
              : section.id === "crime" ? <CrimeSection place={country} />
                : section.id === "markets" || section.id === "news" ? <ExtrasPart place={country} part={section.id} /> : (
              <div className="py-1.5">
                {section.subs.map((sub) => (
                  <Fold key={sub.id} label={sub.label}>
                    {section.id === "history" ? <HistorySection country={country} part={sub.id} />
                      : section.id === "demographics" ? <DemographicsSection country={country} part={sub.id} />
                        : <p className="px-4 pb-2.5 text-[13px] text-mute">{sub.covers}. Coming in phase {sub.phase}.</p>}
                  </Fold>
                ))}
              </div>
            )}
          </Fold>
        ))}
        {onTrade && <button type="button" onClick={onTrade} className="block w-full border-t border-line px-4 py-3 text-left text-sm text-ink/90 hover:bg-white/5 hover:text-ink">Add {country.name} to a practice trade</button>}
        {!IS_STATIC && <a href={pageOf(country)} className="block border-t border-line px-4 py-3 text-sm text-ink/90 hover:bg-white/5 hover:text-ink">Open the full {country.name} page</a>}
      </div>
    </div>
  );
}

/** Markets and News are drawn by public/extras.js. */
function ExtrasPart({ place, part }: { place: Country; part: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => window.MacroExtras?.mount(host.current, place, part), [place, part]);
  return <><div ref={host} />{part === "markets" && <TrendBox place={place} />}</>;
}
