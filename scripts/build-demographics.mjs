// Writes lib/data/demographics.json.
// Usage: node scripts/build-demographics.mjs path/to/factbook.json path/to/cities500.json
//   World Bank population: github.com/datasets/population
//   Everything else: CIA World Factbook (public domain, closed February 2026)
//   Cities: Factbook first, then GeoNames (CC BY 4.0), from the geonamescache package on PyPI
import { readFileSync, writeFileSync } from "node:fs";
import { countries, pagesFor, text } from "./factbook.mjs";

const res = await fetch("https://raw.githubusercontent.com/datasets/population/main/data/population.csv");
if (!res.ok) throw new Error(`population.csv: ${res.status}`);
const bank = {};
for (const line of (await res.text()).trim().split(/\r?\n/).slice(1)) {
  const [value, year, code] = line.split(",").reverse();
  if (value !== "") (bank[code] ??= new Map()).set(+year, +value);
}

const num = (s) => Number(s.replace(/,/g, ""));
/** First number in a Factbook entry, with its year. "NA" and missing entries give null. */
function figure(raw) {
  const t = text(raw);
  const year = t.match(/\((\d{4})[^)]*\)/)?.[1];
  const m = t.replace(/\([^)]*\)/g, "").match(/-?\d[\d,]*(?:\.\d+)?/);
  return m ? { v: num(m[0]), y: year ? +year : null, s: "cia" } : null;
}
/** The West Bank and Gaza have separate pages. Their rates cannot be added, so both are shown. */
function joined(pages, pick) {
  const all = pages.map((p) => figure(pick(p["People and Society"] ?? {})));
  if (all.length < 2) return all[0] ?? null;
  if (all.some((f) => !f)) return null;
  return { v: null, t: all.map((f, i) => `${f.v} (${text(pages[i].Government["Country name"]["conventional short form"].text).replace("Gaza, ", "")})`).join(", "), y: all[0].y, s: "cia" };
}

function ages(pages) {
  const bands = pages.map((p) => p["People and Society"]?.["Age structure"]).filter(Boolean);
  if (!bands.length) return null;
  const keys = Object.keys(bands[0]).filter((k) => /^\d/.test(k));
  const people = [0, 0, 0];
  const percent = [0, 0, 0];
  let year = null;
  for (const b of bands) for (const k of keys) {
    const t = text(b[k].text);
    const slot = /^0/.test(k) ? 0 : /^65/.test(k) ? 2 : 1;
    const m = t.match(/^([\d.]+)%/);
    if (!m) return null;
    percent[slot] += +m[1];
    for (const n of t.matchAll(/(?:male|female) ([\d,]+)/g)) people[slot] += num(n[1]);
    year ??= t.match(/\((\d{4}) est/)?.[1];
  }
  for (const b of bands) for (const k of keys) year ??= text(b[k].text).match(/(\d{4}) est/)?.[1];
  const total = people.reduce((a, b) => a + b);
  const v = bands.length > 1 ? people.map((n) => (n / total) * 100) : percent;
  return { v: v.map((n) => Math.round(n * 10) / 10), y: year ? +year : null, s: "cia" };
}

function splitTop(s, separator) {
  const out = [""];
  let depth = 0;
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === separator && !depth) out.push("");
    else out[out.length - 1] += ch;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
const SHARE = /<?\.?\d[\d.]*(?:\s?-\s?\d[\d.]*)?%/;
/** "Hindu 79.8%, Muslim 14.2%" becomes rows. Anything looser stays as the source's own sentence. */
function groups(entry) {
  const raw = text((entry?.Languages ?? entry)?.text).replace(/\n/g, " ");
  if (!raw || /^(?:none|NA)$/i.test(raw)) return null;
  const notes = [text(entry.note).replace(/^note:\s*/i, "")].filter(Boolean);
  const year = raw.match(/\((\d{4})(?: est\.?)?\)\.?\s*$/)?.[1];
  const body = raw.replace(/\s*\(\d{4}(?: est\.?)?\)\.?\s*$/, "");
  const [list, ...rest] = splitTop(body, ";");
  const items = splitTop(list, ",").map((item) => {
    // Blank out bracketed text so its percentages are not taken for the group's own.
    let depth = 0;
    const flat = [...item].map((ch) => { if (ch === "(") depth++; const hidden = depth > 0; if (ch === ")") depth--; return hidden ? "\u0000" : ch; }).join("");
    const m = flat.match(SHARE);
    if (!m) return { n: item, p: null };
    const detail = item.slice(m.index + m[0].length).trim();
    return { n: `${item.slice(0, m.index).trim()}${detail ? ` ${detail}` : ""}`, p: m[0] };
  });
  // "Kissi, 4.3%" is one group with a stray comma.
  for (let i = items.length - 1; i > 0; i--) if (!items[i].n && !items[i - 1].p) items.splice(i - 1, 2, { n: items[i - 1].n, p: items[i].p });
  // Bars are only drawn from a list that parsed without a single doubt.
  const clean = items.length > 1 && items.every((i) => i.p && i.n && !/[\d/]$/.test(i.n.replace(/\([^)]*\)/g, "").trim()));
  const base = { y: year ? +year : null, s: "cia" };
  if (!clean) return { text: body, note: notes.join(" ") || undefined, ...base };
  return { items, note: [...rest.map((r) => r.replace(/^note\s*-\s*/i, "")), ...notes].join(" ") || undefined, ...base };
}

// --- Cities -------------------------------------------------------------------------------
if (!process.argv[3]) throw new Error("Pass the path to geonamescache's cities500.json");
const geo = {};
for (const c of Object.values(JSON.parse(readFileSync(process.argv[3], "utf8")))) if (c.population > 0) (geo[c.countrycode] ??= []).push(c);
for (const list of Object.values(geo)) list.sort((a, b) => b.population - a.population);

const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f\u02b0-\u02ff'`\u2018\u2019]/g, "").toLowerCase();
const km = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.longitude - a.longitude) * r * Math.cos(((a.latitude + b.latitude) / 2) * r);
  return Math.hypot(x, (b.latitude - a.latitude) * r) * 6371;
};
// Where the local script is not Latin, GeoNames adds scholarly accents that readers do not expect.
const PLAIN = new Set("NP BD LK IN PK AF IR IQ SY SA YE OM AE QA BH KW JO LB IL PS EG LY SD ET ER GR JP TH MM LA KH MN KZ KG TJ TM GE AM RU UA BY BG MK CN KR KP MV BT DZ MA TN MR".split(" "));
const SMALL = new Set(["au", "de", "of", "es", "la", "el", "al", "del", "and", "da"]);
const title = (s) => s.toLowerCase().split(/([\s-])/).map((w, i) => (i && SMALL.has(w) ? w : w.replace(/^(\W*)(\p{L})/u, (_, a, b) => a + b.toUpperCase()).replace(/^N'(\p{L})/u, (_, b) => `N'${b.toUpperCase()}`))).join("");

// Misspelled or since renamed in the Factbook.
const RENAMED = { Mombassa: "Mombasa", Daejon: "Daejeon", Songkla: "Songkhla", "Nur-Sultan": "Astana", Shimkent: "Shymkent" };
const tidy = (name) => name.startsWith("RANGOON") ? "Yangon" : RENAMED[name] ?? RENAMED[title(name)] ?? (name === name.toUpperCase() ? title(name) : name);
// GeoNames entries that are districts, or whose figure is plainly for a wider area.
const SKIP = new Set(["Kampung Baru Subang", "Hlaingthaya", "Winejok", "Himora", "Takeo", "East Jerusalem", "Manukau City", "Battir"]);
// One-city places, and territories where GeoNames has nothing usable.
const ONE_CITY = new Set(["SGP", "HKG", "MAC", "MCO", "VAT", "SHN"]);

function cities(c, pages, area) {
  const found = [];
  for (const p of pages) {
    const raw = text(p["People and Society"]?.["Major urban areas - population"]?.text);
    // The year in brackets closes a run of cities and applies to all of them.
    for (const run of raw.matchAll(/([^]*?)\((\d{4})\)[;,]?\s*/g)) {
      for (const part of run[1].split(/,\s+(?=[\d.]+(?:,\d{3})* )|;\s*/)) {
        const m = part.trim().match(/^([\d.,]+)( million)? (.+?)(?:\s*\(([^)]*)\))?$/);
        if (!m) continue;
        const n = num(m[1]);
        const [, , million, name, tag] = m;
        // One entry dropped the word "million": "1.454 Chon Buri".
        // Another says "872,000 million".
        const pop = (million && n < 1000) || (n < 100 && m[1].includes(".")) ? n * 1e6 : n;
        found.push({ n: tidy(name), p: Math.round(pop), cap: /capital/.test(tag ?? "") || undefined, y: +run[2], s: "cia" });
      }
    }
  }
  found.sort((a, b) => b.p - a.p);
  if (found.length >= 5) return found.slice(0, 5);
  if (ONE_CITY.has(c.iso3)) return found;
  // Suburbs sit close to a bigger city. "Close" shrinks for small islands.
  const near = Math.min(18, Math.sqrt(area || 1e6) / 6);
  const pool = geo[c.iso2?.toUpperCase()] ?? [];
  const placed = [];
  for (const f of found) {
    const hit = pool.find((g) => fold(g.name) === fold(f.n) || g.alternatenames?.some((a) => fold(a) === fold(f.n)));
    if (hit) placed.push(hit);
  }
  // The Factbook lists the biggest urban areas, plus the capital whatever its size. So a GeoNames
  // place "bigger" than a listed non-capital is a district or an error, not a missed city.
  const listed = found.filter((f) => !f.cap).map((f) => f.p);
  const ceiling = listed.length ? Math.min(...listed) : found[0]?.p > 750_000 ? found[0].p : Infinity;
  for (const g of pool) {
    if (found.length >= 5) break;
    if (g.population < 1000 || g.population > ceiling || SKIP.has(g.name) || placed.some((q) => q === g || km(q, g) < near)) continue;
    placed.push(g);
    if (found.some((f) => fold(f.n) === fold(g.name))) continue;
    const name = PLAIN.has(g.countrycode) ? g.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u02b0-\u02ff\u2018\u2019\u0131]/g, (x) => (x === "\u0131" ? "i" : "")) : g.name;
    found.push({ n: name, p: g.population, y: null, s: "geonames" });
  }
  return found.sort((a, b) => b.p - a.p);
}

// --- World Population Review pages, as listed on worldpopulationreview.com/countries ------
const WPR = new Set(`india china united-states indonesia pakistan nigeria brazil bangladesh russia ethiopia mexico japan egypt philippines dr-congo vietnam iran turkey germany tanzania thailand united-kingdom france south-africa italy kenya myanmar colombia sudan uganda south-korea algeria iraq spain argentina afghanistan yemen canada angola ukraine morocco poland uzbekistan mozambique malaysia ghana saudi-arabia peru madagascar ivory-coast cameroon nepal niger venezuela australia north-korea syria mali burkina-faso sri-lanka taiwan malawi zambia chad kazakhstan somalia chile senegal guatemala romania netherlands ecuador cambodia zimbabwe guinea benin rwanda burundi bolivia south-sudan tunisia haiti belgium dominican-republic jordan united-arab-emirates honduras tajikistan papua-new-guinea cuba sweden czechia azerbaijan portugal togo greece israel hungary austria switzerland sierra-leone belarus laos turkmenistan libya kyrgyzstan hong-kong nicaragua paraguay bulgaria serbia republic-of-the-congo el-salvador denmark singapore lebanon liberia central-african-republic palestine oman norway finland mauritania slovakia ireland new-zealand costa-rica kuwait panama croatia georgia eritrea mongolia uruguay puerto-rico qatar namibia bosnia-and-herzegovina moldova armenia gambia jamaica lithuania albania gabon botswana lesotho guinea-bissau slovenia equatorial-guinea latvia north-macedonia bahrain trinidad-and-tobago timor-leste cyprus estonia eswatini mauritius djibouti fiji comoros solomon-islands guyana bhutan macau luxembourg suriname montenegro western-sahara malta maldives cape-verde brunei belize bahamas iceland vanuatu new-caledonia french-polynesia barbados sao-tome-and-principe samoa curacao saint-lucia guam kiribati seychelles grenada micronesia aruba jersey tonga saint-vincent-and-the-grenadines antigua-and-barbuda isle-of-man andorra united-states-virgin-islands cayman-islands dominica guernsey bermuda faroe-islands greenland turks-and-caicos-islands saint-kitts-and-nevis american-samoa sint-maarten northern-mariana-islands liechtenstein british-virgin-islands monaco marshall-islands san-marino saint-martin palau anguilla cook-islands nauru saint-barthelemy wallis-and-futuna tuvalu saint-pierre-and-miquelon saint-helena-ascension-and-tristan-da-cunha montserrat falkland-islands niue vatican-city`.split(" "));
const SLUGS = {
  COD: "dr-congo", COG: "republic-of-the-congo", CIV: "ivory-coast", CPV: "cape-verde", SWZ: "eswatini", VAT: "vatican-city",
  FLK: "falkland-islands", MAC: "macau", WLF: "wallis-and-futuna", MAF: "saint-martin", BLM: "saint-barthelemy",
  FRO: "faroe-islands", SHN: "saint-helena-ascension-and-tristan-da-cunha",
};
const slug = (c) => {
  const s = SLUGS[c.iso3] ?? c.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-");
  return WPR.has(s) ? s : null;
};

const out = {};
const noPage = [];
for (const c of countries) {
  const pages = pagesFor(c);
  const people = (key, sub) => joined(pages, (p) => (sub ? p[key]?.[sub] : p[key])?.text);
  const record = { wpr: slug(c) };
  if (!record.wpr) noPage.push(c.name);

  const series = bank[c.iso3];
  if (series) {
    const last = Math.max(...series.keys());
    record.population = { v: series.get(last), y: last, s: "bank" };
    if (series.has(last - 1)) record.growth = { v: (series.get(last) / series.get(last - 1) - 1) * 100, y: last, s: "bank" };
    record.trend = [...series].filter(([y]) => y % 5 === 0 || y === last).sort(([a], [b]) => a - b);
  } else if (pages.length === 1) {
    const total = pages[0]["People and Society"]?.Population;
    const t = text(total?.total?.text ?? total?.text);
    if (/^[\d,]+ \(/.test(t)) record.population = figure(t);
    else if (t) record.populationText = t.split("\n")[0].replace(/; ?note.*$/i, "");
    record.growth = people("Population growth rate");
  }
  let area = 0;
  for (const p of pages) {
    const a = p.Geography?.Area ?? {};
    const pick = [a.land, a["total "], a.total].map((x) => text(x?.text)).find((t) => /^[\d,.]+ (?:million )?sq km/.test(t));
    if (!pick) { area = 0; break; }
    area += num(pick.match(/^[\d,.]+/)[0]) * (/^[\d,.]+ million/.test(pick) ? 1e6 : 1);
  }
  record.area = area || undefined;
  record.medianAge = people("Median age", "total");
  record.ages = ages(pages);
  record.life = people("Life expectancy at birth", "total population");
  record.birth = people("Birth rate");
  record.death = people("Death rate");
  record.fertility = people("Total fertility rate");
  // Both Palestinian pages give one figure for the two territories together.
  record.urban = figure(pages[0]?.["People and Society"]?.Urbanization?.["urban population"]?.text);
  for (const [key, name] of [["languages", "Languages"], ["religions", "Religions"], ["ethnic", "Ethnic groups"]]) {
    const list = pages.map((p) => groups(p["People and Society"]?.[name])).filter(Boolean);
    if (list.length > 1) record[key] = { text: pages.map((p) => `${text(p.Government["Country name"]["conventional short form"].text).replace("Gaza, ", "")}: ${text((p["People and Society"][name].Languages ?? p["People and Society"][name]).text)}`).join("\n"), y: null, s: "cia" };
    else if (list.length) record[key] = list[0];
  }
  const lived = record.population || c.iso3 === "ALA";
  record.cities = lived ? cities(c, pages, area) : [];
  for (const k of Object.keys(record)) if (record[k] === null && k !== "wpr") delete record[k];
  out[c.iso3] = record;
}
writeFileSync("lib/data/demographics.json", `{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`);
console.log(Object.keys(out).length, "written. No World Population Review page:", noPage.join(", "));
