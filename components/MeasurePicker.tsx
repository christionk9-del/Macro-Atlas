"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Kind } from "@/lib/countries";
import { choicesFor, findChoices, type Choice } from "@/lib/measureList";
import { useFavorites } from "@/lib/useFavorites";
import { Icon } from "./icons";

/** A button that opens the full list of measures, with a search box and stars. */
export function MeasurePicker({ value, onChange, kind, maps = false, onOther, className = "", children }: {
  value: string; onChange: (id: string) => void; kind: Kind;
  /** Offer the plain maps too. */ maps?: boolean;
  /** Called for a measure that only the other area has: the world or the US states. */ onOther?: (id: string, kind: Kind) => void;
  className?: string; /** Goes before the name on the button. */ children?: React.ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const label = choicesFor(kind, maps).find((c) => c.id === value)?.label ?? "Choose";
  const show = () => {
    flushSync(() => setOpen(true));
    const d = box.current;
    if (!d || d.open) return;
    d.showModal();
    // A phone's keyboard would cover the list, so there the search box waits for a tap.
    const first = matchMedia("(pointer: fine)").matches ? "input" : "[aria-current], [data-pick]";
    d.querySelector<HTMLElement>(first)?.focus();
  };
  const what = maps ? "Map" : "Measure";
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`${what}: ${label}`} onClick={show} className={`flex items-center text-left ${className}`}>
        {children}<span className="min-w-0 flex-1 truncate">{label}</span><Icon name="down" className="ml-2 size-4 text-mute" />
      </button>
      {/* Keys stay in here, so Escape closes the list and not the panel behind it. */}
      <dialog ref={box} aria-label={maps ? "Choose a map" : "Choose a measure"} onClose={() => setOpen(false)} onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="pointer-events-auto m-0 mx-auto mt-2 max-h-[min(85dvh,40rem)] w-[calc(100vw-1rem)] max-w-105 overflow-hidden rounded-xl border border-line bg-card p-0 text-ink shadow-2xl backdrop:bg-black/55 md:mt-[9dvh]">
        {open && <List value={value} kind={kind} maps={maps} onClose={() => box.current?.close()}
          onPick={(id) => { box.current?.close(); onChange(id); }} onOther={onOther && ((id, k) => { box.current?.close(); onOther(id, k); })} />}
      </dialog>
    </>
  );
}

function List({ value, kind, maps, onPick, onOther, onClose }: { value: string; kind: Kind; maps: boolean; onPick: (id: string) => void; onOther?: (id: string, kind: Kind) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [favorites, toggle] = useFavorites();
  const body = useRef<HTMLDivElement>(null);
  const all = choicesFor(kind, maps), found = findChoices(all, typed), searching = typed.trim() !== "";
  const other: Kind = kind === "state" ? "country" : "state";
  const elsewhere = onOther && searching ? findChoices(choicesFor(other, false).filter((c) => !all.some((a) => a.id === c.id)), typed) : [];
  const starred = favorites.flatMap((id) => all.find((c) => c.id === id) ?? []);
  const groups: [string, Choice[]][] = searching ? (found.length ? [["Found", found]] : [])
    : [...(starred.length ? [["Favorites", starred] as [string, Choice[]]] : []), ...[...new Set(all.map((c) => c.group))].map((g): [string, Choice[]] => [g, all.filter((c) => c.group === g)])];

  const move = (e: React.KeyboardEvent, step: number) => {
    const rows = [...(body.current?.querySelectorAll<HTMLElement>("[data-pick]") ?? [])];
    if (!rows.length) return;
    e.preventDefault();
    const at = rows.findIndex((r) => r === document.activeElement || r.parentElement?.contains(document.activeElement));
    if (at === 0 && step < 0) return e.currentTarget.querySelector("input")?.focus();
    rows[at < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.min(at + step, rows.length - 1)].focus();
  };
  return (
    <div className="flex max-h-[min(85dvh,40rem)] flex-col" onKeyDown={(e) => { if (e.key === "ArrowDown") move(e, 1); else if (e.key === "ArrowUp") move(e, -1); }}>
      <div className="flex items-center gap-1 border-b border-line p-2">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <input type="text" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Search measures" placeholder="Search, like jobs or rates"
            autoComplete="off" enterKeyHint="go" onKeyDown={(e) => { if (e.key !== "Enter" || !searching) return; e.preventDefault(); /* or the same key press opens the list again */ if (found[0]) onPick(found[0].id); else if (elsewhere[0]) onOther?.(elsewhere[0].id, other); }}
            className="h-11 w-full rounded-lg border border-line bg-abyss pr-3 pl-9 text-base outline-none placeholder:text-mute focus:border-signal md:text-sm" />
        </div>
        <button type="button" onClick={onClose} aria-label="Close the list" className="grid size-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-white/10 hover:text-ink"><Icon name="close" className="size-[18px]" /></button>
      </div>
      <p className="sr-only" role="status">{searching ? `${found.length + elsewhere.length} found` : ""}</p>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {!starred.length && !searching && <p className="px-2 pt-2.5 text-xs text-mute">Tap a star to keep a measure at the top.</p>}
        {blocked && <p role="alert" className="px-2 pt-2.5 text-xs">This browser blocks storage, so favorites last until you close the page.</p>}
        {groups.map(([name, rows]) => (
          <section key={name} aria-label={name}>
            <h3 className="px-2 pt-3 pb-1 text-xs font-medium text-mute">{name}</h3>
            <ul>{rows.map((c) => {
              const on = favorites.includes(c.id);
              return (
                <li key={c.id} className={`flex items-center rounded-lg ${c.id === value ? "bg-[#24406b]" : "hover:bg-white/8"}`}>
                  <button type="button" data-pick="" aria-current={c.id === value || undefined} onClick={() => onPick(c.id)} className="min-h-11 min-w-0 flex-1 rounded-lg px-2 py-2 text-left text-sm">{c.label}</button>
                  <button type="button" aria-pressed={on} aria-label={`Favorite: ${c.label}`} title={on ? "Remove from favorites" : "Add to favorites"} onClick={() => setBlocked(!toggle(c.id))}
                    className={`grid size-11 shrink-0 place-items-center rounded-lg ${on ? "text-gold" : "text-mute hover:text-ink"}`}><Icon name="star" solid={on} className="size-[18px]" /></button>
                </li>
              );
            })}</ul>
          </section>
        ))}
        {elsewhere.length > 0 && (
          <section aria-label={other === "state" ? "US states only" : "World only"}>
            <h3 className="px-2 pt-3 pb-1 text-xs font-medium text-mute">{other === "state" ? "US states only" : "World only"}</h3>
            <ul>{elsewhere.map((c) => <li key={c.id}><button type="button" data-pick="" onClick={() => onOther!(c.id, other)} className="min-h-11 w-full rounded-lg px-2 py-2 text-left text-sm hover:bg-white/8">{c.label}</button></li>)}</ul>
          </section>
        )}
        {searching && !found.length && !elsewhere.length && <p className="px-2 py-4 text-sm text-mute">No measure matches &ldquo;{typed.trim()}&rdquo;.</p>}
      </div>
    </div>
  );
}
