// Builds everything the app shows for US states, from the files in assets/states.
// Usage: node scripts/build-states.mjs path/to/cities500.json
//   BEA SAGDP1: GDP. Census NST-EST2026 and historical estimates: population, births, deaths.
//   Census ACS 2024 (1-year DP02 and DP03, 5-year DP05 added up from counties): income, work, language, race, age.
//   BLS LAUS: unemployment. CDC: life expectancy. history.txt: written for this app.
import { readFileSync, writeFileSync } from "node:fs";

const read = (f) => readFileSync(`assets/states/${f}`, "utf8").replace(/^\uFEFF/, "");
function csv(s) {
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { rows.at(-1).push(cell.trim()); cell = ""; }
    else if (ch === "\n") { rows.at(-1).push(cell.trim()); cell = ""; rows.push([]); }
    else if (ch !== "\r") cell += ch;
  }
  return rows.filter((r) => r.length > 3);
}
const places = JSON.parse(readFileSync("public/data/states.geojson", "utf8")).features.map((f) => f.properties);
const idOf = new Map(places.map((p) => [p.name, p.iso3]));
const table = (f) => { const [head, , ...rows] = csv(read(f)); return Object.fromEntries(rows.filter((r) => idOf.has(r[1])).map((r) => [idOf.get(r[1]), Object.fromEntries(head.map((h, i) => [h, Number(r[i]?.replace(/,/g, ""))]))])); };
const r1 = (n) => Math.round(n * 10) / 10;
const usd = (n) => n >= 1e12 ? `$${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : `$${Math.round(n).toLocaleString("en-US")}`;

// GDP and growth
const [head, ...bea] = csv(read("bea-sagdp1-1997-2025.csv"));
const years = head.slice(8).map(Number);
const gdp = {}, growth = {};
let usGdp = 0;
for (const r of bea) {
  const values = r.slice(8).map(Number);
  if (r[0] === "00000" && r[4] === "3") usGdp = values.at(-1) * 1e6;
  const id = idOf.get(r[1].replace(/\s*\*$/, ""));
  if (!id) continue;
  if (r[4] === "3") gdp[id] = values.map((v, i) => [years[i], Math.round(v * 1e6)]);
  if (r[4] === "2") growth[id] = values.slice(1).map((v, i) => [years[i + 1], r1((v / values[i] - 1) * 100)]);
}
// Population
const population = {};
for (const line of read("census-population-1900-2025.csv").trim().split(/\r?\n/)) {
  const [st, y, v] = line.split(",");
  if (places.some((p) => p.iso3 === `US-${st}`)) (population[`US-${st}`] ??= new Map()).set(+y, +v);
}
const [nh, ...nst] = csv(read("census-nst-est2026.csv"));
const est = {};
for (const r of nst) { const id = idOf.get(r[4]); if (id && r[0] === "040") est[id] = Object.fromEntries(nh.map((h, i) => [h, Number(r[i])])); }
for (const [id, e] of Object.entries(est)) for (let y = 2020; y <= 2026; y++) population[id].set(y, e[`POPESTIMATE${y}`]);
const toYear = (id, last) => [...population[id]].filter(([y]) => y <= last).sort((a, b) => a[0] - b[0]);
const perCapita = Object.fromEntries(Object.entries(gdp).map(([id, s]) => [id, s.map(([y, v]) => [y, Math.round(v / population[id].get(y))])]));

const dp02 = table("census-acs2024-dp02.csv"), dp03 = table("census-acs2024-dp03.csv");
const dp05 = JSON.parse(read("census-acs5y2024-dp05-by-state.json"));
const list = (s, digits = 1) => Object.fromEntries(s.trim().split(/,\s*/).map((x) => { const [k, v] = x.split(" "); return [`US-${k}`, +(+v).toFixed(digits)]; }));

// BLS, seasonally adjusted, November 2026 (preliminary), read from bls.gov/web/laus/lauhsthl.htm on 23 December 2026
const unemployment = list("AL 3.6, AK 4.3, AZ 4.9, AR 3.8, CA 5.0, CO 4.4, CT 5.1, DE 4.6, DC 5.2, FL 4.1, GA 3.4, HI 2.7, ID 3.7, IL 4.3, IN 3.5, IA 3.3, KS 3.9, KY 4.3, LA 3.8, ME 3.3, MD 3.7, MA 4.1, MI 4.9, MN 4.7, MS 3.5, MO 3.6, MT 3.0, NE 2.8, NV 4.6, NH 2.3, NJ 4.1, NM 4.7, NY 4.1, NC 3.4, ND 2.3, OH 3.4, OK 4.0, OR 4.7, PA 3.4, RI 3.4, SC 3.9, SD 2.0, TN 3.5, TX 4.3, UT 3.4, VT 2.6, VA 3.6, WA 4.6, WV 3.9, WI 3.3, WY 3.2");
// CDC National Center for Health Statistics, 2021
const life = list("AL 72.0, AK 74.5, AZ 75.0, AR 72.5, CA 78.3, CO 77.7, CT 79.2, DE 76.3, DC 75.3, FL 76.1, GA 74.3, HI 79.9, ID 77.2, IL 77.1, IN 74.6, IA 77.7, KS 76.0, KY 72.3, LA 72.2, ME 76.7, MD 77.2, MA 79.6, MI 75.7, MN 78.8, MS 70.9, MO 74.6, MT 75.8, NE 77.8, NV 75.1, NH 78.5, NJ 79.0, NM 73.0, NY 79.0, NC 74.9, ND 77.6, OH 74.5, OK 72.7, OR 77.4, PA 76.4, RI 78.5, SC 73.5, SD 76.6, TN 72.4, TX 75.4, UT 78.2, VT 78.4, VA 76.8, WA 78.2, WV 71.0, WI 77.8, WY 75.0");
// Census 2020 urban share
const urban = JSON.parse(read("census-urban-2020.json"));
// Land area in square miles, Census Bureau
const land = list("AL 50645, AK 570641, AZ 113594, AR 52035, CA 155779, CO 103642, CT 4842, DE 1949, DC 61, FL 53625, GA 57513, HI 6423, ID 82643, IL 55519, IN 35826, IA 55857, KS 81759, KY 39486, LA 43204, ME 30843, MD 9707, MA 7800, MI 56539, MN 79627, MS 46923, MO 68742, MT 145546, NE 76824, NV 109781, NH 8953, NJ 7354, NM 121298, NY 47126, NC 48618, ND 69001, OH 40861, OK 68595, OR 95988, PA 44743, RI 1034, SC 30061, SD 75811, TN 41235, TX 261232, UT 82170, VT 9217, VA 39490, WA 66456, WV 24038, WI 54158, WY 97093", 0);
// 2014 table on Wikipedia, "List of U.S. states and territories by religiosity":
// Protestant, Catholic, Latter-day Saint, other Christian, other faiths, not religious. 0 means under 1%.
const religion = Object.fromEntries("MS 79 4 1 0 2 10|AL 80 7 1 0 1 12|LA 58 26 0 2 2 13|TN 77 6 1 1 3 14|SD 58 22 0 0 3 18|TX 50 23 1 2 4 18|AR 75 8 1 0 3 18|GA 70 9 1 2 3 18|NJ 31 34 1 2 14 18|OK 70 8 1 0 2 18|WV 73 6 2 0 3 18|KS 58 18 1 1 4 20|NE 53 23 1 0 4 20|ND 52 26 0 0 3 20|SC 68 10 1 2 3 19|VA 59 12 2 1 6 20|MO 60 16 1 0 3 20|NM 38 34 2 1 4 21|NC 69 9 1 2 3 20|RI 30 42 1 2 5 20|IA 65 18 0 0 1 21|MN 50 22 1 0 5 20|OH 55 18 1 1 4 22|PA 47 24 0 1 6 21|IL 43 28 0 2 6 22|KY 67 10 0 0 2 22|MD 54 15 1 2 8 23|UT 13 5 55 0 4 22|CT 35 33 1 2 7 23|DE 46 22 0 1 6 23|FL 46 21 1 2 6 24|MI 54 18 0 2 5 24|WI 44 25 0 2 4 25|DC 41 20 2 1 9 25|IN 55 18 1 0 2 26|WY 43 14 9 4 3 26|AZ 39 21 5 1 6 27|HI 38 20 3 2 10 26|ID 37 10 19 1 4 27|CA 32 28 1 3 9 27|NY 26 31 0 2 12 27|NV 35 25 4 2 5 28|MT 42 17 4 2 5 30|CO 43 16 2 2 5 29|AK 37 16 5 5 6 31|OR 43 12 4 2 7 31|ME 37 21 2 1 7 31|MA 21 34 1 1 9 32|WA 40 17 3 3 6 32|NH 30 26 1 2 5 36|VT 30 22 0 1 8 37".split("|").map((x) => { const [k, ...v] = x.split(" "); return [`US-${k}`, v.map(Number)]; }));

const shares = (rows) => rows.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([n, v]) => ({ n, p: v < 0.1 ? "<0.1%" : `${r1(v)}%` }));
const INDUSTRY = { "0033": "Farming and mining", "0034": "Construction", "0035": "Manufacturing", "0036": "Wholesale trade", "0037": "Retail", "0038": "Transport and utilities", "0039": "Information", "0040": "Finance and real estate", "0041": "Professional and business services", "0042": "Education and health care", "0043": "Arts, hotels and food service", "0044": "Other services", "0045": "Public administration" };

// Cities. New York's boroughs and similar parts of cities are left out.
if (!process.argv[2]) throw new Error("Pass the path to geonamescache's cities500.json");
const PARTS = /^(Brooklyn|Queens|Manhattan|The Bronx|Staten Island|Jamaica|East New York|Flushing|Borough|Coney Island|Corona|Bensonhurst|Bushwick|Bedford-Stuyvesant|East Flatbush|Sunset Park|Flatbush|Canarsie|South Boston|Dorchester|Jamaica Plain|West Bronx|East Harlem|Harlem|Washington Heights|Upper .* Side|Astoria|Ridgewood|Far Rockaway|Park Slope|Gravesend|Sheepshead Bay|Tremont|Riverdale|Kensington|Morningside Heights|East Village|Hell's Kitchen|Midtown|Woodside|Hollywood|Van Nuys|San Pedro|Boyle Heights|Encinitas Heights|Koreatown|Echo Park|Silver Lake|Universal City|North Hollywood|Reseda|Sherman Oaks|Northridge|Canoga Park|Chinatown|Mira Mesa|Venice|Lincoln Park|West Town|Logan Square|Near .* Side|Uptown|South Shore|Lake View|Chicago Lawn|Belmont Cragin|Rogers Park|Austin|Englewood|Auburn Gresham|Ashburn|Irving Park|Portage Park|Humboldt Park|Albany Park|Brighton Park|Edgewater|Avondale|Gage Park|South Lawndale|Lower West Side|New City|West Ridge|North Lawndale|East Honolulu|Roxbury|East Boston|Borough Park|West Raleigh|North Stamford|Enchanted Hills|Lexington-Fayette|Meads|West Gulfport|East Concord|New South Memphis|Eagle River|Tri-Cities|Metairie Terrace|Kalihi-Palama|Makakilo.*|Waiau.*|Derry Village|West Scarborough|South Peabody|Ironville|Pleasant Ridge|Joint Base.*|Aliamanu.*)$/;
const REAL = { "US-TX": ["Austin"], "US-CO": ["Englewood"] };
const geo = {};
for (const c of Object.values(JSON.parse(readFileSync(process.argv[2], "utf8")))) {
  const id = `US-${c.admin1code}`;
  if (c.countrycode === "US" && c.population > 0 && (!PARTS.test(c.name) || REAL[id]?.includes(c.name))) (geo[id] ??= []).push(c);
}

const facts = {}, demographics = {}, history = {};
const acs = { y: 2024, s: "census" };
for (const p of places) {
  const id = p.iso3, a = dp02[id], b = dp03[id], c = dp05[id], e = est[id];
  const jobs = Object.entries(INDUSTRY).map(([k, n]) => [n, b[`DP03_${k}PE`]]).sort((x, y) => y[1] - x[1]).slice(0, 4);
  facts[id] = {
    overview: [
      { l: "Median household income", t: usd(b.DP03_0062E), ...acs },
      { l: "People in poverty", t: `${b.DP03_0128PE}%`, ...acs },
      { l: "Share of US GDP", t: `${((gdp[id].at(-1)[1] / usGdp) * 100).toFixed(1)}%`, y: 2025, s: "calculated" },
    ],
    prices: [], trade: [], government: [],
    labor: [
      { l: "Unemployment, November 2026", t: `${unemployment[id].toFixed(1)}%`, y: null, s: "bls" },
      { l: "Labor force", t: b.DP03_0003E.toLocaleString("en-US"), ...acs },
      { l: "Largest employers by sector", t: jobs.map(([n, v]) => `${n} ${v}%`).join(", "), ...acs },
      { l: "Adults with a bachelor's degree", t: `${a.DP02_0068PE}%`, ...acs },
    ],
  };
  const cities = [];
  for (const g of (geo[id] ?? []).sort((x, y) => y.population - x.population)) {
    if (cities.length === 5 || (id === "US-DC" && cities.length)) break;
    if (!cities.some((x) => x.n === g.name)) cities.push({ n: g.name, p: g.population, cap: g.name.replace("St.", "Saint") === p.capital || (id === "US-HI" && g.name === "Honolulu") || undefined, y: null, s: "geonames" });
  }
  const total = c.total;
  const [pr, ca, ld, oc, ot, no] = religion[id];
  demographics[id] = {
    wpr: `states/${p.name.toLowerCase().replaceAll(" ", "-")}`,
    population: { v: e.POPESTIMATE2026, y: 2026, s: "census" },
    growth: { v: (e.POPESTIMATE2026 / e.POPESTIMATE2025 - 1) * 100, y: 2026, s: "census" },
    trend: toYear(id, 2026).filter(([y]) => y % 10 === 0 || y === 2026),
    area: Math.round(land[id] * 2.589988),
    medianAge: { v: c.median, y: 2024, s: "census" },
    ages: { v: c.ages.map((n) => r1((n / total) * 100)), y: 2024, s: "census" },
    life: { v: life[id], y: 2021, s: "cdc" },
    birth: { v: e.RBIRTH2026, y: 2026, s: "census" },
    death: { v: e.RDEATH2026, y: 2026, s: "census" },
    urban: { v: urban[id], y: 2020, s: "census" },
    languages: { items: shares([["English only", a.DP02_0113PE], ["Spanish", a.DP02_0116PE], ["Other Indo-European languages", a.DP02_0118PE], ["Asian and Pacific Island languages", a.DP02_0120PE], ["Other languages", a.DP02_0122PE]]), note: "Spoken at home, age 5 and over", ...acs },
    religions: { items: [["Protestant", pr], ["Catholic", ca], ["Latter-day Saint", ld], ["Other Christian", oc], ["Other faiths", ot], ["Not religious", no]].sort((x, y) => y[1] - x[1]).map(([n, v]) => ({ n, p: v ? `${v}%` : "<1%" })), y: 2014, s: "wikipedia" },
    ethnic: { items: shares(Object.entries(c.race).map(([n, v]) => [n, (v / total) * 100])), note: "2020 to 2024 average. Hispanic people can be of any race and are counted once.", ...acs },
    cities,
  };
}

const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const TITLES = { "US-GA": "History of Georgia (U.S. state)", "US-WA": "History of Washington (state)", "US-NY": "History of New York (state)", "US-DC": "History of Washington, D.C." };
let now = null;
for (const line of read("history.txt").trim().split("\n")) {
  const first = line.match(/^([A-Z]{2})\|(.+)\|(\d+)$/);
  if (first) {
    const id = `US-${first[1]}`, p = places.find((x) => x.iso3 === id), n = +first[3];
    now = history[id] = {
      wikipedia: TITLES[id] ?? `History of ${p.name}`, own: true, summary: [], timeline: [], conflicts: [],
      government: n ? { type: "State government with an elected governor and legislature", capital: p.capital, status: `${ordinal(n)} state${n <= 13 ? " to ratify the Constitution" : ""}`, independence: `${first[2]} (statehood)` }
        : { type: "Elected mayor and council, under the authority of Congress", status: "Federal district" },
    };
  } else if (!now.summary.length) now.summary.push(line);
  else {
    const [when, text] = line.replace(/^!/, "").split("|");
    now.timeline.push({ when, text });
    if (line[0] === "!") now.conflicts.push({ when, text });
  }
}

const bea1 = { name: "Bureau of Economic Analysis", url: "https://www.bea.gov/data/gdp/gdp-state" };
const census = (what, url) => ({ name: what, url });
writeFileSync("lib/data/states.json", JSON.stringify({
  series: {
    "gdp": { source: bea1, values: gdp },
    "gdp-per-capita": { source: { name: "BEA GDP and Census Bureau population", url: bea1.url }, values: perCapita },
    "gdp-growth": { source: bea1, values: growth },
    "unemployment": { source: census("Census Bureau survey (ACS)", "https://data.census.gov/table/ACSDP1Y2024.DP03"), values: Object.fromEntries(places.map((p) => [p.iso3, [[2024, dp03[p.iso3].DP03_0009PE]]])) },
    "population": { source: census("Census Bureau", "https://www.census.gov/programs-surveys/popest.html"), values: Object.fromEntries(places.map((p) => [p.iso3, toYear(p.iso3, 2025).filter(([y]) => y >= 1960)])) },
  }, facts,
}));
// Merge into the country files, replacing any earlier state entries.
for (const [file, add] of [["demographics", demographics], ["history", history]]) {
  const all = JSON.parse(readFileSync(`lib/data/${file}.json`, "utf8"));
  for (const k of Object.keys(all)) if (k.startsWith("US-")) delete all[k];
  Object.assign(all, add);
  writeFileSync(`lib/data/${file}.json`, `{\n${Object.entries(all).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`);
}
console.log(places.length, "states,", Object.keys(history).length, "histories,", Object.keys(gdp).length, "GDP series");
for (const k of ["US-AL", "US-TX", "US-DC"]) console.log(k, JSON.stringify({ g: gdp[k].at(-1), pc: perCapita[k].at(-1), gr: growth[k].at(-1), f: facts[k], d: demographics[k] }).slice(0, 2300));
const missing = places.filter((p) => !history[p.iso3] || !religion[p.iso3] || !land[p.iso3] || urban[p.iso3] == null || (demographics[p.iso3].cities.length < 5));
console.log("check:", missing.map((p) => p.name).join(", ") || "complete");
console.log(places.map((p) => `${p.iso3.slice(3)}: ${demographics[p.iso3].cities.map((x) => x.n + (x.cap ? "*" : "")).join(", ")}`).join("\n"));
