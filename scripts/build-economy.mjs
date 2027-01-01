// Writes lib/data/series.json (figures by year, for the maps, charts and rankings) and
// lib/data/economy.json (single facts for the Economics drop-down).
// Usage: node scripts/build-economy.mjs path/to/factbook.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { CURRENCIES } from "./currencies.mjs";
import { countries, pagesFor, text } from "./factbook.mjs";

const known = new Set(countries.map((c) => c.iso3));
async function table(url) {
  const res = await fetch(`https://raw.githubusercontent.com/datasets/${url}`);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const out = {};
  for (const line of (await res.text()).trim().split(/\r?\n/).slice(1)) {
    const [value, year, code] = line.split(",").reverse();
    if (known.has(code) && value !== "" && Number.isFinite(+value)) (out[code] ??= []).push([+year, +value]);
  }
  for (const s of Object.values(out)) s.sort((a, b) => a[0] - b[0]);
  return out;
}
const round = (n, digits) => Number(n.toFixed(digits));
const map = (data, fn) => Object.fromEntries(Object.entries(data).map(([k, s]) => [k, s.map(([y, v]) => [y, fn(v)])]));
const [gdp, population, inflation] = await Promise.all([
  table("gdp/main/data/gdp.csv"), table("population/main/data/population.csv"), table("inflation/main/data/inflation-consumer.csv"),
]);
const perCapita = {};
for (const [k, s] of Object.entries(gdp)) {
  const people = new Map(population[k]);
  const rows = s.filter(([y]) => people.get(y)).map(([y, v]) => [y, Math.round(v / people.get(y))]);
  if (rows.length) perCapita[k] = rows;
}

const amount = (raw) => {
  const m = text(raw).match(/(-)?\$?(-)?([\d,.]+)( trillion| billion| million)?/);
  if (!m || !/\d/.test(m[3])) return null;
  return (m[1] || m[2] ? -1 : 1) * Number(m[3].replace(/,/g, "")) * ({ " trillion": 1e12, " billion": 1e9, " million": 1e6 }[m[4]] ?? 1);
};
/** "Exports 2024", "Exports 2023" and so on, as [year, value]. */
const byYear = (entry) => Object.entries(entry ?? {}).flatMap(([k, v]) => {
  const year = k.match(/(\d{4})$/)?.[1];
  const n = year && amount(v.text);
  return n == null || n === "" ? [] : [[+year, n]];
}).sort((a, b) => a[0] - b[0]);
const money = (n) => {
  const sign = n < 0 ? "\u2212" : "";
  const a = Math.abs(n);
  for (const [size, unit] of [[1e12, "T"], [1e9, "B"], [1e6, "M"]]) if (a >= size) return `${sign}$${(a / size).toFixed(a / size >= 100 ? 0 : 2)}${unit}`;
  return `${sign}$${Math.round(a).toLocaleString("en-US")}`;
};
const upper = (t) => t && t[0].toUpperCase() + t.slice(1);
const yearIn = (t) => +(t.match(/\((\d{4})[^)]*\)\s*$/)?.[1] ?? 0) || null;

const growth = {}, unemployment = {}, trade = {}, facts = {};
for (const c of countries) {
  const pages = pagesFor(c);
  if (!pages.length) continue;
  const e = pages[0].Economy ?? {};
  const g = byYear(e["Real GDP growth rate"]);
  if (g.length) growth[c.iso3] = g;
  const u = byYear(e["Unemployment rate"]);
  if (u.length) unemployment[c.iso3] = u;
  const exports = byYear(e.Exports), imports = byYear(e.Imports);
  const size = new Map(gdp[c.iso3]);
  const balance = exports.flatMap(([y, x]) => {
    const m = imports.find(([z]) => z === y)?.[1];
    return m == null || !size.get(y) ? [] : [[y, round(((x - m) / size.get(y)) * 100, 1)]];
  });
  if (balance.length) trade[c.iso3] = balance;

  const f = { overview: [], prices: [], labor: [], trade: [], government: [] };
  const add = (sub, l, t, y) => { if (t) f[sub].push({ l, t: upper(t), y: y || null, s: "cia" }); };
  const plain = (sub, l, entry) => { const t = text(entry?.text).replace(/\n/g, " "); add(sub, l, t.replace(/\s*\(\d{4}[^)]*\)\s*$/, ""), yearIn(t)); };
  const last = (sub, l, rows, format) => { const r = rows.at(-1); if (r) add(sub, l, format(r[1]), r[0]); };
  const currency = text(e["Exchange rates"]?.Currency?.text ?? e["Exchange rates"]?.text).match(/^(.*?)\s*\(([A-Z]{3})\)/);
  if (CURRENCIES[c.iso3]) f.overview.push({ l: "Currency", t: CURRENCIES[c.iso3], y: 2026, s: "iso" });
  else if (c.iso3 === "USA") add("overview", "Currency", "US dollar (USD)");
  else if (currency && currency[1].length < 50) add("overview", "Currency", `${currency[1][0].toUpperCase()}${currency[1].slice(1)} (${currency[2]})`);
  plain("overview", "Main industries", e.Industries);
  last("prices", "Food, share of household spending", e["Average household expenditures"]?.["on food"] ? [[yearIn(text(e["Average household expenditures"]["on food"].text)), amount(e["Average household expenditures"]["on food"].text)]] : [], (n) => `${n}%`);
  const force = text(e["Labor force"]?.text);
  const people = force.match(/^([\d.,]+(?: million)?)/)?.[1];
  add("labor", "Labor force", people, yearIn(force));
  const youth = text(e["Youth unemployment rate (ages 15-24)"]?.total?.text);
  add("labor", "Youth unemployment", youth.match(/^[\d.]+%/)?.[0], yearIn(youth));
  last("trade", "Exports", exports, money);
  last("trade", "Imports", imports, money);
  last("trade", "Current account balance", byYear(e["Current account balance"]), money);
  plain("trade", "Top export partners", e["Exports - partners"]);
  plain("trade", "Top import partners", e["Imports - partners"]);
  plain("trade", "Top exports", e["Exports - commodities"]);
  last("government", "Public debt, share of GDP", byYear(e["Public debt"]), (n) => `${n}%`);
  const rev = text(e.Budget?.revenues?.text), exp = text(e.Budget?.expenditures?.text);
  const [r, x] = [amount(rev), amount(exp)];
  if (r != null && x != null && rev && exp) {
    add("government", "Revenue", money(r), yearIn(rev));
    add("government", "Spending", money(x), yearIn(exp));
    if (yearIn(rev) === yearIn(exp)) f.government.push({ l: "Budget balance", t: money(r - x), y: yearIn(rev), s: "calculated" });
  }
  facts[c.iso3] = f;
}

const saved = new Date().toISOString().slice(0, 10);
const wb = (code) => ({ name: "World Bank", url: `https://data.worldbank.org/indicator/${code}` });
const cia = { name: "CIA World Factbook", url: "https://github.com/factbook/factbook.json" };
const series = {
  "gdp": { country: wb("NY.GDP.MKTP.CD"), values: map(gdp, Math.round) },
  "gdp-per-capita": { country: wb("NY.GDP.PCAP.CD"), values: perCapita },
  "gdp-growth": { country: cia, values: growth },
  "inflation": { country: wb("FP.CPI.TOTL.ZG"), values: map(inflation, (v) => round(v, 2)) },
  "unemployment": { country: cia, values: unemployment },
  "trade-balance": { country: { name: "CIA trade and World Bank GDP figures", url: cia.url }, values: trade },
  "population": { country: wb("SP.POP.TOTL"), values: map(population, Math.round) },
};
// US states, when scripts/build-states.mjs has been run.
if (existsSync("lib/data/states.json")) {
  const states = JSON.parse(readFileSync("lib/data/states.json", "utf8"));
  for (const [id, s] of Object.entries(states.series)) { series[id].state = s.source; Object.assign(series[id].values, s.values); }
  Object.assign(facts, states.facts);
}
writeFileSync("lib/data/series.json", JSON.stringify(Object.fromEntries(Object.entries(series).map(([id, s]) => [id, { metricId: id, saved, ...s }]))));
writeFileSync("lib/data/economy.json", `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`);
for (const [id, s] of Object.entries(series)) console.log(id, Object.keys(s.values).length, JSON.stringify(s.values.USA?.at(-1)));
