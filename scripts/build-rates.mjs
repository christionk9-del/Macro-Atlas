// Writes lib/data/policy-rate.json: the full history of each central bank's rate, year by year.
// Usage: node scripts/build-rates.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readRates } from "../lib/bankRates.ts";

const file = "lib/data/policy-rate.json";
const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
const s = await readRates("1990-01-01", old, new Date().toISOString().slice(0, 10));
writeFileSync(file, JSON.stringify(s));
for (const [id, rows] of Object.entries(s.values)) console.log(id, rows[0].join(" "), "to", rows.at(-1).join(" "), s.dates[id]);
