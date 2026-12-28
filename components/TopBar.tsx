"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Country } from "@/lib/countries";
import { Flag } from "./CountryPanel";
import { IS_STATIC } from "@/lib/paths";
import { useAlerts } from "@/lib/useAlerts";
import { Icon } from "./icons";

export type Drawer = "rankings" | "compare" | "info" | "trade" | "agents" | "export" | null;
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchPlaces(places: Country[], text: string, limit = 7): Country[] {
  const q = plain(text.trim());
  if (!q) return [];
  const score = (c: Country) => {
    const n = plain(c.name);
    if (n === q || c.iso3.toLowerCase() === q || c.iso3.toLowerCase() === `us-${q}`) return 0;
    if (n.startsWith(q)) return 1;
    if (n.split(/[\s-]/).some((w) => w.startsWith(q))) return 2;
    if (c.capital && plain(c.capital).startsWith(q)) return 3;
    return n.includes(q) ? 4 : 9;
  };
  return places.map((c) => [score(c), c] as const).filter(([s]) => s < 9)
    .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, limit).map(([, c]) => c);
}

/** A text box that finds a place by name, code or capital. */
export function PlaceSearch({ places, onPick, placeholder, shortcut = false }: { places: Country[]; onPick: (c: Country) => void; placeholder: string; shortcut?: boolean }) {
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const found = useMemo(() => searchPlaces(places, text), [places, text]);
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || /^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);
  const choose = (c: Country) => { onPick(c); setText(""); setOpen(false); input.current?.blur(); };
  return (
    <div className="relative w-full" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
      <input ref={input} type="text" role="combobox" aria-expanded={open && found.length > 0} aria-controls="found" aria-label={placeholder}
        placeholder={placeholder} value={text} autoComplete="off" enterKeyHint="search"
        onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(i + 1, found.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && found[at]) choose(found[at]);
          else if (e.key === "Escape") { e.stopPropagation(); setText(""); input.current?.blur(); }
        }}
        className="h-9 w-full rounded-lg border border-line bg-card/90 pr-9 pl-9 text-base outline-none placeholder:text-mute focus:border-signal md:text-sm" />
      {shortcut && <kbd className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded border border-line px-1.5 text-xs text-mute max-md:hidden">/</kbd>}
      {open && text.trim() && (
        <ul id="found" role="listbox" className="glass absolute inset-x-0 top-11 z-40 overflow-hidden rounded-lg py-1">
          {found.length === 0 && <li className="px-3 py-2 text-sm text-mute">No match</li>}
          {found.map((c, i) => (
            <li key={c.iso3} role="option" aria-selected={i === at}>
              <button type="button" onMouseEnter={() => setAt(i)} onClick={() => choose(c)}
                className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm ${i === at ? "bg-white/10" : ""}`}>
                <Flag country={c} className="h-4 w-6" /><span className="flex-1">{c.name}</span>
                <span className="text-xs text-mute">{c.kind === "state" ? "US state" : c.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TopBar({ places, onPick, onHome, drawer, onDrawer }: { places: Country[]; onHome: () => void; onPick: (c: Country) => void; drawer: Drawer; onDrawer: (d: Drawer) => void }) {
  const alerts = useAlerts();
  const toggle = (d: Exclude<Drawer, null>) => onDrawer(drawer === d ? null : d);
  const button = "flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm font-medium hover:bg-white/10 aria-pressed:bg-white/12 md:px-3";
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-abyss/85 px-3 backdrop-blur-md md:gap-4 md:px-4">
      <div className="shrink-0 text-lg font-bold tracking-tight md:w-72 md:text-xl">
        <button type="button" onClick={onHome} title="Back to the start" className="flex h-9 items-center gap-2.5 rounded-lg">
          <Icon name="globe" className="size-7 text-gold" />
          <span className="max-md:sr-only">Macro<span className="text-gold">Atlas</span></span>
        </button>
      </div>
      <div className="mx-auto w-full max-w-88 min-w-0"><PlaceSearch places={places} onPick={onPick} placeholder="Search places" shortcut /></div>
      <nav className="flex shrink-0 items-center gap-1 md:justify-end md:gap-2" aria-label="Tools">
        {!IS_STATIC && <a href="/countries" className={`${button} max-lg:hidden`}>Browse</a>}
        <button type="button" aria-pressed={drawer === "rankings"} onClick={() => toggle("rankings")} className={button}><Icon name="rankings" className="size-[18px]" /><span className="max-md:sr-only">Rankings</span></button>
        <button type="button" aria-pressed={drawer === "compare"} onClick={() => toggle("compare")} className={`${button} md:border md:border-line`}><Icon name="compare" className="size-[18px]" /><span className="max-md:sr-only">Compare</span></button>
        <button type="button" aria-pressed={drawer === "trade"} onClick={() => toggle("trade")} className={`${button} max-md:hidden`}><Icon name="trade" className="size-[18px]" /><span className="max-lg:sr-only">Trade</span></button>
        <button type="button" onClick={() => void window.MacroExtras?.toggleAlerts()} aria-pressed={alerts.on} aria-label="Alerts" title={alerts.on ? "Alerts are on" : "Alerts are off"} className={`${button} ${alerts.on ? "text-gold" : "text-mute"}`}><Icon name="bell" solid={alerts.on} className="size-5" /></button>
        {!IS_STATIC && <button type="button" aria-pressed={drawer === "agents"} onClick={() => toggle("agents")} aria-label="Agents" title="Agents" className={button}><Icon name="bot" className="size-5" /></button>}
        <button type="button" aria-pressed={drawer === "info"} onClick={() => toggle("info")} aria-label="About the data" className={`${button} text-mute ${IS_STATIC ? "" : "max-md:hidden"}`}><Icon name="info" className="size-5" /></button>
      </nav>
    </header>
  );
}
