// Turns the saved housing files in assets/housing into lib/data/housing.json (the Real Estate
// section) and dist-ready map data (house-prices.json). Nothing is estimated: a place missing
// from a source is simply left out.
import { readFileSync, writeFileSync } from "node:fs";

const csv = (f) => {
  const [head, ...rows] = readFileSync(`assets/housing/${f}`, "utf8").trim().split(/\r?\n/)
    .map((l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const fc = JSON.parse(readFileSync("public/data/countries.geojson", "utf8"));
const iso3 = {};
for (const { properties: p } of fc.features) if (p.iso2) iso3[p.iso2.toUpperCase()] ??= p.iso3;
const n = (v, d = 1) => (v === "" || v == null ? null : Number(Number(v).toFixed(d)));
const quarter = (d) => `Q${Math.ceil(Number(d.slice(5, 7)) / 3)} ${d.slice(0, 4)}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const month = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const countries = {}, states = {}, growth = {};
const of = (code) => { const id = iso3[code]; return id ? (countries[id] ??= {}) : null; };

// BIS prices. One point a year (the last quarter published in it) keeps the chart light.
for (const [file, key] of [["bis-real-index.csv", "real"], ["bis-nominal-index.csv", "nominal"]]) {
  for (const r of csv(file)) {
    const c = r.price && of(r.country_code);
    if (!c) continue;
    const pts = (c[key] ??= []), y = Number(r.date.slice(0, 4)), v = n(r.price);
    if (pts.at(-1)?.[0] === y) pts.at(-1)[1] = v; else pts.push([y, v]);
    if (!c.at || r.date > c.at) c.at = r.date;
  }
}
for (const [file, key] of [["bis-real-year.csv", "realYear"], ["bis-nominal-year.csv", "nominalYear"]])
  for (const r of csv(file)) {
    const c = r.price && of(r.country_code);
    if (!c) continue;
    if (r.date === c.at) c[key] = n(r.price);
    if (key === "nominalYear" && r.date.endsWith("12-31")) (growth[iso3[r.country_code]] ??= []).push([Number(r.date.slice(0, 4)), n(r.price)]);
  }
for (const c of Object.values(countries)) if (c.at) c.at = quarter(c.at);

// Eurostat home ownership and housing costs. The UK and Kosovo are left out: Eurostat does not
// allow commercial reuse of their figures.
const skip = new Set(["EU", "EA", "UK", "GB", "XK"]);
for (const r of csv("eurostat-home-ownership.csv")) {
  const c = r.owner_percent && !skip.has(r.country_code) && of(r.country_code);
  if (c && !(c.own?.[0] > Number(r.year))) c.own = [Number(r.year), n(r.owner_percent), n(r.owner_no_mortgage_percent), n(r.owner_with_mortgage_percent)];
}
for (const r of csv("eurostat-overburden.csv")) {
  const c = r.overburden_rate && Number(r.year) >= 2020 && !skip.has(r.geo) && of(r.geo === "EL" ? "GR" : r.geo);
  if (c && !(c.over?.[0] > Number(r.year))) c.over = [Number(r.year), n(r.overburden_rate)];
}
for (const r of csv("ecb-mortgage-rates.csv")) {
  const c = r.rate && of(r.country_code);
  if (c && !(c.rateAt > r.month)) { c.rateAt = r.month; c.rate = [month(r.month), n(r.rate, 2)]; }
}
for (const c of Object.values(countries)) delete c.rateAt;

const us = csv("census-homeownership.csv").filter((r) => r.region === "United States" && r.homeownership_rate).at(-1);
countries.USA.ownUs = [`${us.quarter.slice(5)} ${us.quarter.slice(0, 4)}`, n(us.homeownership_rate), n(us.rental_vacancy_rate)];

// US states: FHFA prices, Census home values, Realtor.com listings.
const quarterly = {};
for (const r of csv("fhfa-states.csv")) if (r.index_nsa) (quarterly[`US-${r.state_code}`] ??= {})[r.date] = Number(r.index_nsa);
for (const [id, q] of Object.entries(quarterly)) {
  const s = (states[id] = { index: [] }), dates = Object.keys(q).sort(), last = dates.at(-1);
  const yearAgo = (d) => `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`;
  for (const d of dates) {
    const y = Number(d.slice(0, 4)), v = n(q[d]);
    if (s.index.at(-1)?.[0] === y) s.index.at(-1)[1] = v; else s.index.push([y, v]);
    if (d.slice(5, 7) === "10" && q[yearAgo(d)]) (growth[id] ??= []).push([y, n((q[d] / q[yearAgo(d)] - 1) * 100)]);
  }
  s.at = quarter(last);
  s.year = n((q[last] / q[yearAgo(last)] - 1) * 100);
}
const code = Object.fromEntries(csv("fhfa-states.csv").map((r) => [r.state, `US-${r.state_code}`]));
for (const r of csv("acs-2024-5yr-housing.csv")) {
  const s = states[code[r.state]];
  if (s) { s.value = Number(r.median_home_value); s.own = n(r.homeownership_pct); }
}
for (const r of csv("realtor-2026-11.csv")) {
  const t = r.state === "US" ? countries.USA : states[`US-${r.state}`];
  t.list = [r.listings, r.listings_year_ago, r.price, r.price_year_ago, r.days, r.days_year_ago].map(Number);
}

const saved = new Date().toISOString().slice(0, 10);
writeFileSync("lib/data/housing.json", JSON.stringify({ saved, listingsMonth: "Nov 2026", countries, states }));
writeFileSync("lib/data/house-prices.json", JSON.stringify({
  metricId: "house-prices", saved,
  country: { name: "Bank for International Settlements, before inflation", url: "https://data.bis.org/topics/RPP" },
  state: { name: "Federal Housing Finance Agency, before inflation", url: "https://www.fhfa.gov/data/hpi" },
  values: growth,
}));
console.log(Object.keys(countries).length, "countries,", Object.values(countries).filter((c) => c.real).length, "with prices,", Object.keys(states).length, "states");
