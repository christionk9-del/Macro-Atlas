// Writes lib/data/government-debt.json: the CIA's figures, and a saved copy of the whole map for when the World Bank is down.
// Usage: node scripts/build-debt.mjs path/to/factbook.json
import { writeFileSync } from "node:fs";
import { allLevels, central, joinDebt } from "../lib/debtSums.ts";
import { countries, pagesFor, text } from "./factbook.mjs";

const cia = {};
for (const c of countries) {
  const rows = Object.entries(pagesFor(c)[0]?.Economy?.["Public debt"] ?? {}).flatMap(([k, v]) => {
    const year = k.match(/^Public debt (\d{4})$/)?.[1], n = text(v.text).match(/^([\d.]+)% of GDP/)?.[1];
    return year && n ? [[+year, +n]] : [];
  }).sort((a, b) => a[0] - b[0]);
  if (rows.length) cia[c.iso3] = rows;
}
const series = joinDebt(await allLevels(), await central(), cia, countries.map((c) => c.iso3), new Date().toISOString().slice(0, 10));
writeFileSync("lib/data/government-debt.json", JSON.stringify({ cia, series }));
const count = {};
for (const s of Object.values(series.by)) count[s.name] = (count[s.name] ?? 0) + 1;
console.log(count, Object.keys(cia).length);
