"use client";

import { useEffect, useRef, useState } from "react";
import { saveFile } from "@/lib/exportImage";
import { MAX_KB, MAX_ROWS, readCsv, TEMPLATE, writeCsv, type Reading } from "@/lib/portfolio/csv";
import { deleteHoldings, KEY, keepHoldings, readHoldings } from "@/lib/portfolio/store";
import { check, COMMODITIES, COUNTRIES, countryName, CURRENCIES, currencyName, dayFromNow, digits, draftOf, emptyDraft, KINDS, MAX_HOLDINGS, MAX_LABEL, type Draft, type Field, type Holding, type Problems } from "@/lib/portfolio/types";
import { Shell } from "./Drawers";
import { Icon } from "./icons";

const strong = "min-h-11 rounded-lg bg-[#24406b] px-4 text-sm font-semibold hover:brightness-125 disabled:opacity-50";
const plain = "min-h-11 rounded-lg border border-line px-4 text-sm font-medium hover:bg-white/10 disabled:opacity-50";
const input = "mt-1 h-11 w-full min-w-0 rounded-lg border border-line bg-card px-3 text-base text-ink outline-none focus:border-signal aria-invalid:border-[#ff9d94] md:text-sm [color-scheme:dark]";
const wrongText = "text-[#ffb4ad]";
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const money = (h: Holding) => (h.amount == null ? "No data" : `${h.amount.toLocaleString("en-US", { maximumFractionDigits: 15 })} ${h.amountCurrency}`);
const share = (h: Holding) => (h.weight == null ? "No data" : `${digits(h.weight)}%`);
const about = (h: Holding) => [title(h.kind), h.country && countryName(h.country), h.currency && currencyName(h.currency), h.commodity && COMMODITIES[h.commodity]].filter(Boolean).join(" · ");
const BLOCKED = "This browser is blocking storage, so this is lost when you close the page.";

type Page = { on: "list" } | { on: "form"; editing: Holding | null } | { on: "import" };

/** What the visitor holds, written down by them and kept in this browser only. */
export default function Portfolio({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const [{ list, bad }, setSaved] = useState(readHoldings);
  const [page, setPage] = useState<Page>({ on: "list" });
  const [say, setSay] = useState("");
  const [undo, setUndo] = useState<{ holding: Holding; at: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const blocked = useRef(false);
  const top = useRef<HTMLDivElement>(null), said = useRef<HTMLParagraphElement>(null), undoer = useRef<HTMLButtonElement>(null);

  // Another tab may change the list.
  useEffect(() => {
    const again = (e: StorageEvent) => { if (e.key === KEY || e.key === null) setSaved(readHoldings()); };
    addEventListener("storage", again);
    return () => removeEventListener("storage", again);
  }, []);
  useEffect(() => { top.current?.parentElement?.scrollTo({ top: 0 }); }, [page]);
  useEffect(() => { if (undo) undoer.current?.focus(); }, [undo]);

  const change = (next: (now: Holding[]) => Holding[], done: string) => {
    const after = next(blocked.current ? list : readHoldings().list);
    blocked.current = !keepHoldings(after);
    setSaved({ list: after, bad: 0 });
    setSay(blocked.current ? `${done} ${BLOCKED}` : done);
    setUndo(null);
  };
  const toList = () => { setPage({ on: "list" }); requestAnimationFrame(() => said.current?.focus({ preventScroll: true })); };
  const go = (p: Page) => { setSay(""); setUndo(null); setAsking(false); setPage(p); };
  const save = (blob: string, name: string) => void saveFile(new Blob([blob], { type: "text/csv;charset=utf-8" }), name).then((ok) => { if (!ok) setSay("Tap again to save the file."); });

  return (
    <Shell title="My portfolio" onClose={onClose}>
      <div ref={top} />
      <button type="button" onClick={page.on === "list" ? onBack : () => { setSay(""); toList(); }} className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg px-2 text-[13px] text-mute hover:text-ink">
        <Icon name="down" className="size-4 rotate-90" />{page.on === "list" ? "Agents" : "My portfolio"}
      </button>
      <p ref={said} tabIndex={-1} role="status" className={`text-[13px] outline-none ${say ? "mb-2" : ""}`}>{say}
        {undo && <> <button ref={undoer} type="button" onClick={() => { const { holding, at } = undo; change((now) => (now.length >= MAX_HOLDINGS ? now : now.toSpliced(at, 0, holding)), `${holding.label} is back.`); said.current?.focus(); }} className="min-h-11 px-2 font-semibold underline underline-offset-2">Undo</button></>}
      </p>
      {page.on === "form" && <Form editing={page.editing} onCancel={() => { setSay(""); toList(); }} onSave={(h) => {
        change((now) => (now.some((x) => x.id === h.id) ? now.map((x) => (x.id === h.id ? h : x)) : [...now, h].slice(0, MAX_HOLDINGS)), `Saved ${h.label}.`);
        toList();
      }} />}
      {page.on === "import" && <Import held={list.length} onTemplate={() => save(TEMPLATE, "my-portfolio-template.csv")} onSave={(found, replace) => {
        change((now) => [...(replace ? [] : now), ...found].slice(0, MAX_HOLDINGS), `${replace ? "Replaced your list with" : "Added"} ${many(found.length, "holding")}.`);
        toList();
      }} />}
      {page.on === "list" && (
        <>
          <p className="text-[13px] text-mute">Write down what you hold. Your holdings stay in this browser only and are never sent to us. Clearing your browser&rsquo;s data deletes them, so download a copy.</p>
          {bad > 0 && <p className="mt-2 text-[13px] text-gold">{many(bad, "saved entry", "saved entries")} could not be read and {bad === 1 ? "is" : "are"} not shown.</p>}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className={strong} disabled={list.length >= MAX_HOLDINGS} onClick={() => go({ on: "form", editing: null })}>Add a holding</button>
            <button type="button" className={plain} onClick={() => go({ on: "import" })}>Import a CSV</button>
          </div>
          {list.length >= MAX_HOLDINGS && <p className="mt-2 text-[13px] text-mute">You have reached the limit of {MAX_HOLDINGS} holdings.</p>}
          {!list.length ? <p className="mt-5 text-[13.5px] text-mute">Nothing here yet.</p> : (
            <>
              <h3 className="mt-5 mb-1 text-[13.5px] font-semibold">{many(list.length, "holding")}</h3>
              <ul>
                {list.map((h, i) => (
                  <li key={h.id} className="border-b border-line py-2.5 last:border-0">
                    <div className="flex items-start gap-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-semibold break-words">{h.label}</p>
                        <p className="text-[13px] text-mute">{about(h)}</p>
                      </div>
                      <button type="button" aria-label={`Edit ${h.label}`} onClick={() => go({ on: "form", editing: h })} className="min-h-11 rounded-lg px-3 text-[13px] font-semibold text-signal hover:bg-white/10">Edit</button>
                      <button type="button" aria-label={`Remove ${h.label}`} onClick={() => { change((now) => now.filter((x) => x.id !== h.id), `Removed ${h.label}.`); setUndo({ holding: h, at: i }); }} className="grid size-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-white/10 hover:text-ink"><Icon name="close" className="size-4" /></button>
                    </div>
                    <dl className="flex flex-wrap gap-x-5 text-[13px]">
                      <div className="flex gap-1.5"><dt className="text-mute">Amount</dt><dd className={h.amount == null ? "text-mute" : "font-semibold tabular-nums"}>{money(h)}</dd></div>
                      <div className="flex gap-1.5"><dt className="text-mute">Weight</dt><dd className={h.weight == null ? "text-mute" : "font-semibold tabular-nums"}>{share(h)}</dd></div>
                    </dl>
                    <p className="mt-0.5 text-xs text-mute">Your entry, {longDay(h.asOf)}</p>
                  </li>
                ))}
              </ul>
              <button type="button" className={`${plain} mt-3 w-full`} onClick={() => save(writeCsv(list), `my-portfolio-${dayFromNow()}.csv`)}>Download my holdings as CSV</button>
            </>
          )}
          {(list.length > 0 || bad > 0) && (asking ? (
            <div role="group" aria-label="Delete my portfolio" className="mt-3 rounded-xl border border-line p-3">
              <p className="text-[13.5px]">Delete {list.length ? many(list.length, "holding") : "everything"} from this browser? This can&rsquo;t be undone.</p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button type="button" autoFocus className={plain} onClick={() => { setAsking(false); said.current?.focus(); }}>Keep it</button>
                <button type="button" className={`${plain} ${wrongText}`} onClick={() => {
                  const gone = deleteHoldings();
                  blocked.current = !gone;
                  setSaved({ list: [], bad: 0 }); setAsking(false); setUndo(null);
                  setSay(gone ? "Your portfolio was deleted from this browser." : "This browser is blocking storage. Clear this site’s data in your browser’s settings to delete it.");
                  said.current?.focus();
                }}>Delete</button>
              </div>
            </div>
          ) : <button type="button" className={`mt-1 min-h-11 w-full rounded-lg text-[13px] hover:bg-white/10 ${wrongText}`} onClick={() => { setSay(""); setUndo(null); setAsking(true); }}>Delete my portfolio</button>)}
        </>
      )}
      <p className="mt-4 text-xs text-mute">A record for you to keep. Not investment advice.</p>
    </Shell>
  );
}

function Form({ editing, onSave, onCancel }: { editing: Holding | null; onSave: (h: Holding) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => (editing ? draftOf(editing) : emptyDraft()));
  const [problems, setProblems] = useState<Problems>({});
  const form = useRef<HTMLFormElement>(null);
  const set = (f: Field, v: string) => { setDraft((d) => ({ ...d, [f]: v })); setProblems(({ [f]: _, ...rest }) => rest); };
  // Everything a field needs to be read out with its own problem.
  const field = (f: Field) => ({ name: f, value: draft[f], "aria-invalid": !!problems[f], "aria-describedby": problems[f] ? `bad-${f}` : undefined, className: input, onChange: (e: { target: { value: string } }) => set(f, e.target.value) });
  const row = (f: Field, label: string, control: React.ReactNode) => (
    <div>
      <label className="block text-[13px] text-mute">{label}{control}</label>
      {problems[f] && <p id={`bad-${f}`} className={`mt-1 text-[13px] ${wrongText}`}>{problems[f]}</p>}
    </div>
  );
  const currencies = CURRENCIES.map((c) => <option key={c} value={c}>{c}, {currencyName(c)}</option>);
  return (
    <form ref={form} noValidate aria-label={editing ? `Edit ${editing.label}` : "Add a holding"} className="space-y-3"
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
      onSubmit={(e) => {
        e.preventDefault();
        const got = check(draft, editing?.id ?? crypto.randomUUID());
        if ("holding" in got) return onSave(got.holding);
        setProblems(got.problems);
        const first = (Object.keys(draft) as Field[]).find((f) => got.problems[f]);
        requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
      }}>
      <h3 className="text-[15px] font-semibold">{editing ? "Edit this holding" : "Add a holding"}</h3>
      {row("label", "Name", <input {...field("label")} autoFocus required maxLength={MAX_LABEL} autoComplete="off" />)}
      {row("kind", "Kind", <select {...field("kind")} required><option value="">Choose one</option>{KINDS.map((k) => <option key={k} value={k}>{title(k)}</option>)}</select>)}
      {row("country", "Country (optional)", <select {...field("country")}><option value="">Not set</option>{COUNTRIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>)}
      {row("currency", "Currency (optional)", <select {...field("currency")}><option value="">Not set</option>{currencies}</select>)}
      {row("commodity", "Commodity (optional)", <select {...field("commodity")}><option value="">Not set</option>{Object.entries(COMMODITIES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>)}
      <div className="grid grid-cols-2 gap-2">
        {row("amount", "Amount (optional)", <input {...field("amount")} inputMode="decimal" autoComplete="off" />)}
        {row("amount_currency", "Amount is in", <select {...field("amount_currency")}><option value="">Not set</option>{currencies}</select>)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {row("weight", "Weight, % (optional)", <input {...field("weight")} inputMode="decimal" autoComplete="off" />)}
        {row("as_of", "Date of this entry", <input {...field("as_of")} type="date" required max={dayFromNow()} />)}
      </div>
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button type="submit" className={strong}>Save</button>
        <button type="button" className={plain} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Import({ held, onTemplate, onSave }: { held: number; onTemplate: () => void; onSave: (found: Holding[], replace: boolean) => void }) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [name, setName] = useState("");
  const [replace, setReplace] = useState(false);
  const result = useRef<HTMLDivElement>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setName(file.name);
    let got: Reading;
    if (file.size > MAX_KB * 1024) got = { error: `This file is ${Math.ceil(file.size / 1024)} KB. The limit is ${MAX_KB} KB.` };
    else try { got = readCsv(await file.text(), dayFromNow()); } catch { got = { error: "This file could not be opened. Choose it again." }; }
    setReading(got);
    requestAnimationFrame(() => result.current?.focus({ preventScroll: true }));
  };
  const good = reading && "good" in reading ? reading.good : [], wrong = reading && "wrong" in reading ? reading.wrong : [];
  const room = MAX_HOLDINGS - (replace ? 0 : held), fits = good.length <= room;
  return (
    <div className="space-y-3 text-[13px]" onKeyDown={(e) => { if (e.key === "Escape" && reading) { e.stopPropagation(); setReading(null); } }}>
      <h3 className="text-[15px] font-semibold">Import a CSV</h3>
      <p className="text-mute">Use the template&rsquo;s headings. Only label and kind are required. Countries and currencies are three-letter codes, such as JPN and JPY. The file is read in this browser and is not sent anywhere.</p>
      <p className="text-mute">Limits: {MAX_KB} KB and {MAX_ROWS} rows.</p>
      <button type="button" className={`${plain} w-full`} onClick={onTemplate}>Download the template</button>
      <label className="block text-mute">Your CSV file
        <input type="file" autoFocus accept=".csv,text/csv" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }}
          className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-card p-1.5 text-sm text-ink file:mr-3 file:min-h-8 file:rounded-md file:border-0 file:bg-[#24406b] file:px-3 file:font-semibold file:text-ink" />
      </label>
      {reading && (
        <div ref={result} tabIndex={-1} role="group" aria-label="Preview" className="outline-none">
          <h4 className="text-[13.5px] font-semibold break-words">Preview of {name}</h4>
          {"error" in reading ? <p role="alert" className={`mt-1 ${wrongText}`}>{reading.error}</p> : (
            <>
              <p role="status" className="mt-1 text-mute">{many(good.length, "row")} ready{wrong.length > 0 && `, ${many(wrong.length, "row")} with problems, which will be left out`}. Nothing is saved yet.</p>
              {reading.undated > 0 && <p className="mt-1 text-mute">{many(reading.undated, "row has", "rows have")} no date and will carry today&rsquo;s, the day you entered {reading.undated === 1 ? "it" : "them"}.</p>}
              {wrong.length > 0 && <ul aria-label="Rows with problems" className="mt-2 space-y-1.5">{wrong.map((w) => <li key={w.row} className={`break-words ${wrongText}`}>Row {w.row}{w.label && ` (${w.label})`}: {w.says.join(" ")}</li>)}</ul>}
              {good.length > 0 && (
                <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Rows that are ready">
                  <table className="w-full text-left text-[12.5px]">
                    <thead><tr className="text-mute">{["Name", "About", "Amount", "Weight", "Date"].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
                    <tbody>{good.map((h) => <tr key={h.id} className="border-t border-line align-top"><td className="min-w-28 px-2 py-1.5 break-words">{h.label}</td><td className="min-w-32 px-2 py-1.5">{about(h)}</td><td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{money(h)}</td><td className="px-2 py-1.5 whitespace-nowrap tabular-nums">{share(h)}</td><td className="px-2 py-1.5 whitespace-nowrap">{h.asOf}</td></tr>)}</tbody>
                  </table>
                </div>
              )}
              {good.length > 0 && held > 0 && <label className="mt-1 flex min-h-11 cursor-pointer items-center justify-between gap-3">Replace the {many(held, "holding")} I have now
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="size-5 accent-signal" /></label>}
              {!fits && <p className={wrongText}>You can keep {MAX_HOLDINGS} holdings, and there is room for {many(room, "more", "more")}.</p>}
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" className={strong} disabled={!good.length || !fits} onClick={() => onSave(good, replace)}>{replace ? "Replace with" : "Add"} {many(good.length, "holding")}</button>
                <button type="button" className={plain} onClick={() => setReading(null)}>Clear</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
