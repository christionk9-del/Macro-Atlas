import { check, draftOf, FIELDS, MAX_HOLDINGS, type Draft, type Field, type Holding } from "./types";

// Reads and writes holdings as CSV, in the browser.
export const MAX_KB = 200;
export const MAX_ROWS = MAX_HOLDINGS;
/** Only the headings, so nobody saves an example as a holding. */
export const TEMPLATE = `${FIELDS.join(",")}\r\n`;

/** Cells by row. Quoted cells may hold commas, quotes and line breaks. Null when a quote is never closed. */
function cells(text: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (quoted) return null;
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export interface RowProblem { /** As numbered in a spreadsheet, headings first. */ row: number; label: string; says: string[] }
export type Reading = { error: string } | { good: Holding[]; wrong: RowProblem[]; /** Rows without a date, which get the import day. */ undated: number };

/** Every row is either a holding or has a reason why not. Nothing is saved here. */
export function readCsv(text: string, today: string): Reading {
  if (text.includes("\uFFFD") || text.includes("\0")) return { error: "This file’s text could not be read. In your spreadsheet, save it as “CSV UTF-8” and try again." };
  const rows = cells(text.replace(/^\uFEFF/, ""));
  if (!rows) return { error: "A quotation mark is opened but never closed, so the rows can’t be told apart." };
  const at = rows.findIndex((r) => r.some((c) => c.trim()));
  if (at < 0) return { error: "This file is empty." };
  const head = rows[at].map((c) => c.trim().toLowerCase());
  if (head.length === 1 && /[;\t]/.test(head[0])) return { error: "The columns must be separated by commas." };
  const unknown = head.filter((h) => !FIELDS.includes(h as Field));
  if (unknown.length) return { error: `Unknown column: ${unknown.map((u) => u.slice(0, 30) || "(no heading)").join(", ")}. The first row must hold the template’s headings.` };
  if (new Set(head).size < head.length) return { error: "The same column appears twice." };
  const missing = (["label", "kind"] as const).filter((f) => !head.includes(f));
  if (missing.length) return { error: `Missing column: ${missing.join(", ")}. The first row must hold the template’s headings.` };
  const body = rows.map((r, i) => [r, i + 1] as const).slice(at + 1).filter(([r]) => r.some((c) => c.trim()));
  if (!body.length) return { error: "There are headings but no holdings under them." };
  if (body.length > MAX_ROWS) return { error: `This file has ${body.length} rows. The limit is ${MAX_ROWS}.` };
  const good: Holding[] = [], wrong: RowProblem[] = [];
  let undated = 0;
  for (const [r, row] of body) {
    const draft = Object.fromEntries(FIELDS.map((f) => [f, r[head.indexOf(f)] ?? ""])) as Draft;
    // Our own file puts a ' before a label that a spreadsheet would run as a formula.
    draft.label = draft.label.replace(/^'(?=[=+\-@])/, "");
    const label = draft.label.trim().slice(0, 40), dated = !!draft.as_of.trim();
    if (r.length > head.length && r.slice(head.length).some((c) => c.trim())) { wrong.push({ row, label, says: ["Too many cells. Put quotation marks around a cell that has a comma in it."] }); continue; }
    if (!dated) draft.as_of = today;
    const got = check(draft, crypto.randomUUID());
    if ("problems" in got) wrong.push({ row, label, says: FIELDS.flatMap((f) => (got.problems[f] ? [`${f}: ${got.problems[f]}`] : [])) });
    else { good.push(got.holding); if (!dated) undated++; }
  }
  return { good, wrong, undated };
}

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function writeCsv(list: Holding[]): string {
  const rows = list.map((h) => { const d = draftOf(h); return FIELDS.map((f) => cell(f === "label" && /^[=+\-@]/.test(d.label) ? `'${d.label}` : d[f])).join(","); });
  // The mark at the front tells Excel the text is UTF-8.
  return `\uFEFF${[FIELDS.join(","), ...rows].join("\r\n")}\r\n`;
}
