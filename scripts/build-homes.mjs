// Home prices and rents in US dollars, scores for law and corruption, and the bull and bear map.
// Reads the official files saved in assets/housing and assets/markets, and asks the World Bank for
// the two scores. Nothing is estimated: a missing figure is left out, and so is any that Eurostat
// marks as its own estimate. Behind a proxy, run with NODE_USE_ENV_PROXY=1.
import { readFileSync, writeFileSync } from "node:fs";

const csv = (f) => {
  const [head, ...rows] = readFileSync(`assets/${f}`, "utf8").trim().split(/\r?\n/)
    .map((l) => [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1]));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const json = (f) => JSON.parse(readFileSync(f, "utf8"));
const iso3 = {};
for (const { properties: p } of json("public/data/countries.geojson").features) if (p.iso2) iso3[p.iso2.toUpperCase()] ??= p.iso3;
const idOf = (code) => iso3[code === "EL" ? "GR" : code];
const saved = new Date().toISOString().slice(0, 10);
const round = (v, to = 1) => Math.round(v / to) * to;
const write = (f, data) => writeFileSync(f, JSON.stringify(data));

const CENSUS = { name: "US Census Bureau, American Community Survey", url: "https://www.census.gov/programs-surveys/acs" };
const EUROSTAT = { name: "Eurostat home sales", url: "https://ec.europa.eu/eurostat/databrowser/view/prc_hpi_hsva/default/table" };
const LAND = { name: "HM Land Registry, UK House Price Index", url: "https://www.gov.uk/government/collections/uk-house-price-index-reports" };
// Eurostat does not allow commercial reuse of its UK and Kosovo figures.
const skip = new Set(["UK", "XK"]);
const rate = Object.fromEntries(csv("housing/worldbank-euro-pound.csv").map((r) => [r.year, { EUR: Number(r.eur_per_usd), GBP: Number(r.gbp_per_usd) }]));

// ---------- average home price ----------
const price = {}, by = {}, rents = {}, places = {};
const add = (id, year, value) => (price[id] ??= []).push([year, value]);
const of = (id) => (places[id] ??= {});

// US: total value of owner-occupied homes divided by their number. Medians come as published.
const fips = Object.fromEntries(csv("housing/acs-2024-5yr-housing.csv").map((r) => [r.state_fips, r.state]));
const code = Object.fromEntries(csv("housing/fhfa-states.csv").map((r) => [r.state, `US-${r.state_code}`]));
for (const r of csv("housing/acs-1yr-homes.csv")) {
  const id = r.fips === "US" ? "USA" : code[fips[r.fips]];
  if (!id) continue; // Puerto Rico
  const year = Number(r.year);
  if (r.aggregate_value && r.owner_occupied_units) add(id, year, round(r.aggregate_value / r.owner_occupied_units));
  if (r.median_rent && id !== "USA") (rents[id] ??= []).push([year, Number(r.median_rent)]);
  if (id === "USA") by.USA = CENSUS;
  const p = of(id);
  p.price = { year, usd: price[id].at(-1)[1], median: Number(r.median_value) || null, src: "census" };
  p.rent = { at: String(year), src: "census", all: Number(r.median_rent) || null, rows: [["Studio", "studio"], ["1 bedroom", "1"], ["2 bedrooms", "2"], ["3 bedrooms", "3"], ["4 bedrooms", "4"], ["5 or more bedrooms", "5plus"]]
    .flatMap(([label, k]) => (r[`rent_${k}`] ? [[label, Number(r[`rent_${k}`])]] : [])) };
}

// Europe: total paid for homes in a year divided by the number sold.
for (const r of csv("housing/eurostat-home-sales.csv")) {
  const id = !skip.has(r.geo) && idOf(r.geo), flags = r.value_flag + r.number_flag;
  if (!id || flags.includes("e") || !Number(r.number) || !rate[r.year]?.EUR) continue;
  const local = r.value_eur / r.number;
  add(id, Number(r.year), round(local / rate[r.year].EUR));
  by[id] = EUROSTAT;
  of(id).price = { year: Number(r.year), usd: price[id].at(-1)[1], local: round(local), cur: "€", rate: rate[r.year].EUR, src: "sales",
    ...(flags.includes("p") ? { note: "provisional" } : flags.includes("d") ? { note: "Eurostat says this country defines sales differently" } : {}) };
}

// UK: the mean of the twelve monthly averages, turned into dollars at that year's rate.
const TYPES = [["Detached", "detached"], ["Semi-detached", "semi_detached"], ["Terraced", "terraced"], ["Flat", "flat"]];
const months = Object.groupBy(csv("housing/uk-home-prices.csv"), (r) => r.date.slice(0, 4));
for (const [year, rows] of Object.entries(months)) {
  if (rows.length !== 12 || !rate[year]?.GBP) continue;
  const mean = (k) => (rows.every((r) => r[k]) ? rows.reduce((s, r) => s + Number(r[k]), 0) / 12 : null);
  const usd = (v) => round(v / rate[year].GBP);
  add("GBR", Number(year), usd(mean("average")));
  of("GBR").price = { year: Number(year), usd: usd(mean("average")), local: round(mean("average")), cur: "£", rate: rate[year].GBP, src: "land",
    types: TYPES.flatMap(([label, k]) => (mean(k) ? [[label, usd(mean(k)), round(mean(k))]] : [])) };
}
by.GBR = LAND;
for (const s of Object.values(price)) s.sort((a, b) => a[0] - b[0]);
write("lib/data/home-price.json", { metricId: "home-price", saved, country: EUROSTAT, state: CENSUS, by, values: price });
write("lib/data/rent.json", { metricId: "rent", saved, country: CENSUS, state: CENSUS, values: rents });

// ---------- rent by type of home, outside the US ----------
const market = json("public/data/markets.json");
const fx = { "€": market.fx.EUR.at(-1), "£": market.fx.GBP.at(-1) };
const row = (label, local, cur) => [label, round(local / fx[cur], 10), local];
const HOMES = [["1-bedroom flat", "FLAT1"], ["2-bedroom flat", "FLAT2"], ["3-bedroom flat", "FLAT3"], ["Attached house", "HOUSE_ND"], ["Detached house", "HOUSE_D"]];
const NAMES = { "Bruxelles/Brussel": "Brussels", Praha: "Prague", København: "Copenhagen", Athina: "Athens", Roma: "Rome", Lefkosia: "Nicosia", Wien: "Vienna", Warszawa: "Warsaw", Lisboa: "Lisbon", Bucuresti: "Bucharest",
  "Den Haag": "The Hague", "Tiranë (Tirana)": "Tirana", "Beograd (Belgrade)": "Belgrade", Reykjavik: "Reykjavík" };
const cities = Object.groupBy(csv("housing/eurostat-capital-rents.csv").filter((r) => r.year === "2026" && (/_CAP$/.test(r.geo) || r.geo === "NL_DEL")), (r) => r.geo.slice(0, 2));
for (const [geo, rows] of Object.entries(cities)) {
  const id = !skip.has(geo) && idOf(geo);
  if (!id) continue;
  of(id).rent = { at: "2026", src: "rents", city: NAMES[rows[0].city] ?? rows[0].city, cur: "€", rate: fx["€"], rateAt: market.asOf,
    rows: HOMES.flatMap(([label, type]) => { const r = rows.find((x) => x.type === type); return r ? [row(label, Number(r.eur), "€")] : []; }) };
}
const uk = csv("housing/uk-rents.csv")[0];
const pounds = (label, key) => row(label, Number(uk[key]), "£");
places.GBR.rent = { at: uk.month, src: "ons", cur: "£", rate: fx["£"], rateAt: market.asOf, all: pounds("All", "Rental price")[1], allLocal: Number(uk["Rental price"]), rows: [
  pounds("1 bedroom", "Rental price one bed"), pounds("2 bedrooms", "Rental price two bed"), pounds("3 bedrooms", "Rental price three bed"), pounds("4 or more bedrooms", "Rental price four or more bed"),
  pounds("Flat", "Rental price flat maisonette"), pounds("Terraced house", "Rental price terraced"), pounds("Semi-detached house", "Rental price semidetached"), pounds("Detached house", "Rental price detached"),
] };
write("public/data/homes.json", { saved, places });

// ---------- bulls and bears ----------
// Stocks: the latest month of the country's share price index against its average over ten months.
// Currencies: today's value in dollars against its average over about forty weeks.
const pct = (a, b) => Number(((a / b - 1) * 100).toFixed(1));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const stocks = {}, currencies = {};
const shares = Object.groupBy(csv("markets/oecd-share-prices.csv"), (r) => r.country);
const newest = Object.values(shares).map((r) => r.at(-1).month).sort().at(-1);
for (const [c, rows] of Object.entries(shares)) {
  const v = rows.map((r) => Number(r.index)), id = idOf(c), at = rows.at(-1).month;
  // Every one of the last thirteen months must be there, and the last must be the newest or the one before.
  const span = (Number(at.slice(0, 4)) - Number(rows.at(-13)?.month.slice(0, 4))) * 12 + Number(at.slice(5)) - Number(rows.at(-13)?.month.slice(5));
  // An index that has stopped moving is no longer being updated.
  if (!id || span !== 12 || v.at(-1) === v.at(-2) || at < newest.replace(/\d\d$/, (m) => String(m - 1).padStart(2, "0"))) continue;
  stocks[id] = { at, off: pct(v.at(-1), mean(v.slice(-10))), year: pct(v.at(-1), v.at(-13)), series: `SPASTT01${c}M661N` };
}
const last = market.dates.at(-1), daysBack = (d) => (new Date(last) - new Date(d)) / 864e5;
const weekly = market.dates.map((d, i) => [d, i]).filter(([d], i, all) => i === 0 || i === all.length - 1 || new Date(d) - new Date(all[i - 1][0]) >= 6 * 864e5);
for (const [id, cur] of Object.entries(market.cur)) {
  const s = market.fx[cur];
  if (!s || cur === "USD") continue;
  const value = weekly.filter(([d]) => daysBack(d) <= 280).map(([, i]) => (s[i] > 0 ? 1 / s[i] : null));
  if (value.includes(null) || value.length < 35 || !(s[0] > 0)) continue;
  currencies[id] = { at: last, code: cur, off: pct(value.at(-1), mean(value)), year: pct(1 / s.at(-1), 1 / s[0]) };
}
write("public/data/trend.json", { saved, from: market.dates[0], stocks, currencies });

// ---------- law and corruption ----------
for (const [id, indicator] of [["rule-of-law", "GOV_WGI_RL.SC"], ["corruption", "GOV_WGI_CC.SC"]]) {
  const res = await fetch(`https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&date=1990:2030&per_page=20000`);
  const values = {};
  for (const r of (await res.json())[1]) if (r.countryiso3code && r.value != null) (values[r.countryiso3code] ??= []).push([Number(r.date), Number(r.value.toFixed(1))]);
  for (const s of Object.values(values)) s.sort((a, b) => a[0] - b[0]);
  write(`lib/data/${id}.json`, { metricId: id, saved, country: { name: "World Bank, Worldwide Governance Indicators", url: "https://www.worldbank.org/en/publication/worldwide-governance-indicators" }, values });
  console.log(id, Object.keys(values).length);
}
const q = (o, f) => { const v = Object.entries(o).filter(([k]) => f(k)).map(([, s]) => s.at(-1)[1]).sort((a, b) => a - b); return [v.length, v[0], ...[1, 2, 3, 4, 5, 6].map((i) => v[Math.floor((v.length * i) / 7)]), v.at(-1)]; };
const us = (k) => k.startsWith("US-");
console.log("price", q(price, (k) => !us(k)), q(price, us), "rent", q(rents, us), Object.keys(places).length, "places", Object.keys(stocks).length, "stocks", Object.keys(currencies).length, "currencies");
