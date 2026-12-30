import { check, digits, MAX_HOLDINGS, type Draft, type Holding } from "./types";

// Holdings stay in this browser. Nothing here, or in anything that calls it, sends them to a server.
export const KEY = "macro-atlas:portfolio";

const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? digits(v) : v == null ? "" : "?");
/** The saved holdings, and how many entries made no sense and were passed over. */
export function readHoldings(): { list: Holding[]; bad: number } {
  let saved: unknown;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return { list: [], bad: 1 }; }
  if (!Array.isArray(saved)) return { list: [], bad: 1 };
  const list: Holding[] = [], ids = new Set<string>();
  for (const x of saved.slice(0, MAX_HOLDINGS) as Record<string, unknown>[]) {
    if (!x || typeof x !== "object" || typeof x.id !== "string" || !x.id || ids.has(x.id)) continue;
    const draft: Draft = {
      label: typeof x.label === "string" ? x.label : "", kind: text(x.kind), country: text(x.country), currency: text(x.currency), commodity: text(x.commodity),
      amount: text(x.amount), amount_currency: text(x.amountCurrency), weight: text(x.weight), as_of: text(x.asOf),
    };
    const got = check(draft, x.id);
    if ("holding" in got) { ids.add(x.id); list.push(got.holding); }
  }
  return { list, bad: saved.length - list.length };
}
/** False when the browser blocks storage or it is full. */
export function keepHoldings(list: Holding[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}
export function deleteHoldings(): boolean {
  try { localStorage.removeItem(KEY); return true; } catch { return false; }
}
