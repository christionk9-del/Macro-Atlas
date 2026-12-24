// Turns an archive of the CIA World Factbook into lib/data/history.json.
// Usage: node scripts/build-history.mjs path/to/factbook.json
//   git clone --depth 1 https://github.com/factbook/factbook.json
// The Factbook is in the public domain. The CIA closed it on 4 February 2026.
// Every sentence is copied word for word. This script only sorts sentences; it writes none.
import { writeFileSync } from "node:fs";
import { countries, pagesFor, text } from "./factbook.mjs";

// A sentence ends at . ! or ? before a space and a capital, unless the dot belongs to an abbreviation.
function sentences(paragraph) {
  const parts = paragraph.split(/(?<=[.!?]["')]?)\s+(?=["'(]?[A-Z\u00c0-\u00dd])/);
  const out = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    if (prev && /(?:\b(?:St|Mr|Mrs|Dr|Gen|Lt|Col|Sgt|Capt|Jr|Sr|No|vs|Mt|Ft|Rev|Gov|Pres|Adm|Maj)|\b[A-Z]|\b[A-Z]\.[A-Z])\.$/.test(prev) && !/\b(?:US|UK|UN|EU|BC|AD)\.$/.test(prev)) {
      out[out.length - 1] += ` ${p}`;
    } else out.push(p);
  }
  // "He resigned in 2012" means nothing alone, so it stays with the sentence before it.
  const joined = [];
  for (const s of out) {
    if (joined.length && /^(?:He|She|They|It|Its|His|Her|Their|This|That|These|Those|Both|However|The latter|The former|The two|The move|The agreement|Subsequent)\b/.test(s)) {
      joined[joined.length - 1] += ` ${s}`;
    } else joined.push(s);
  }
  return joined;
}

const WHEN = new RegExp([
  "\\b(?:1st|2nd|3rd|\\d{1,2}th)(?:(?:,? (?:and|to|or|through) (?:the )?|-)(?:1st|2nd|3rd|\\d{1,2}th))? (?:century|centuries)(?: B\\.?C\\.?E?\\.?| A\\.?D\\.?)?",
  "\\b(?:A\\.?D\\.? )?\\d{1,4} ?(?:B\\.C\\.E?\\.?|BCE?|A\\.D\\.)",
  "\\b1[0-9]{3}s?(?:-(?:\\d{2}|\\d{4})\\b)?", "\\b20[0-3][0-9]s?(?:-(?:\\d{2}|\\d{4})\\b)?",
  "\\bA\\.?D\\.? \\d{1,4}",
].join("|"));
function when(sentence) {
  // "As of April 2024" says when the text was written, not when something happened.
  const s = sentence.replace(/\b(as of|by) (?:early |mid-|late )?(?:[A-Z][a-z]+ )?\d{4}/g, "$1");
  const m = s.match(WHEN);
  if (!m) return null;
  // "1,500 people" and "1000 km" are not dates.
  const after = s.slice(m.index + m[0].length);
  const before = s.slice(0, m.index);
  if (/^(?:,\d| (?:km|people|square|sq|miles|nm|troops|islands|soldiers|refugees|meters))/.test(after) || /[\d,$.]$/.test(before)) return null;
  const n = Number(m[0].match(/\d+/)[0]);
  let year = /centur/.test(m[0]) ? (n - 1) * 100 : n;
  if (/B\.?C/.test(m[0])) year = -(/centur/.test(m[0]) ? n * 100 : n);
  // "late 20th century" sorts after 1930, not at 1900.
  const part = /centur/.test(m[0]) && before.match(/\b(early|mid|middle|late|latter half of the|second half of the)[- ]$/i)?.[1].toLowerCase();
  if (part && part !== "early") year += part.startsWith("mid") ? 45 : 70;
  const label = /^(?:early|mid|late)$/.test(part ?? "") ? `${part[0].toUpperCase()}${part.slice(1)}${part === "mid" ? "-" : " "}${m[0]}` : m[0];
  // "late 17th and early 18th centuries" yields one of the two.
  return { when: /^\D*\d+\w\w centuries/.test(label) ? label.replace("centuries", "century") : label, year };
}
const CONFLICT = /\b(?:(?<!Cold )(?<!post-)(?<!post)War|wars?|warfare|civil war|invad\w*|invasions?|coups?|conflicts?|insurgen\w*|rebel\w*|uprisings?|revolts?|genocide|occupied|occupation|cease-?fire|hostilities|massacre\w*|militants?|battles?|fighting|siege|guerrillas?|militias?)\b(?!-crimes)/i;

// Two Factbook pages can cover one place in almost the same words.
const wordsOf = (s) => new Set(s.toLowerCase().match(/\w{4,}/g) ?? []);
function repeats(list, year, s) {
  const a = wordsOf(s);
  return list.some((e) => {
    if (e.year !== year) return false;
    const b = wordsOf(e.text);
    const shared = [...a].filter((w) => b.has(w)).length;
    return shared / Math.min(a.size, b.size) > 0.6;
  });
}

// Wikipedia article titles. All of them were confirmed to exist on 23 December 2026.
const THE = new Set(["USA", "GBR", "NLD", "PHL", "MDV", "COM", "MHL", "SLB", "CAF", "DOM", "BHS", "GMB", "ARE", "CYM", "COK",
  "VGB", "IMN", "SYC", "TCA", "MNP", "PCN"]);
const TITLES = {
  COG: "History of the Republic of the Congo", COD: "History of the Democratic Republic of the Congo",
  GEO: "History of Georgia (country)", VAT: "History of Vatican City", FLK: "History of the Falkland Islands",
  FSM: "History of the Federated States of Micronesia", SGS: "History of South Georgia and the South Sandwich Islands",
  STP: "History of S\u00e3o Tom\u00e9 and Pr\u00edncipe", MAC: "History of Macau", WLF: "History of Wallis and Futuna",
  MAF: "History of Saint Martin", BLM: "History of Saint Barth\u00e9lemy", FRO: "History of the Faroe Islands",
  CIV: "History of Ivory Coast", CPV: "History of Cape Verde", SWZ: "History of Eswatini", CZE: "History of the Czech Republic",
  VIR: "History of the United States Virgin Islands", HMD: "Heard Island and McDonald Islands",
  IOA: "Australian Indian Ocean Territories", ATF: "French Southern and Antarctic Lands", KAS: "Siachen Glacier",
  ATC: "Ashmore and Cartier Islands", IOT: "British Indian Ocean Territory",
};

const out = {};
const missing = [];
for (const c of countries) {
  const sources = pagesFor(c);
  const wikipedia = TITLES[c.iso3] ?? `History of ${THE.has(c.iso3) ? "the " : ""}${c.name}`;
  if (!sources.length) {
    missing.push(c.name);
    out[c.iso3] = { wikipedia, summary: [], timeline: [], conflicts: [], government: {} };
    continue;
  }
  const paragraphs = [...new Set(sources.flatMap((d) => text(d.Introduction?.Background?.text).split("\n").filter(Boolean)))];
  const dated = [];
  const conflicts = [];
  for (const p of paragraphs) for (const s of sentences(p)) {
    const w = when(s);
    if (w && !repeats(dated, w.year, s)) dated.push({ ...w, text: s });
    // "Since World War II, the economy..." is not about the war.
    if (CONFLICT.test(s.replace(/since (?:the end of )?World War I+/gi, "")) && !repeats(conflicts, w?.year ?? null, s)) conflicts.push({ when: w?.when ?? null, year: w?.year ?? null, text: s });
  }
  const g = sources[0].Government ?? {};
  const field = (v) => { const t = text(v?.text).replace(/\n/g, "; "); return t && !/^(?:none|NA)$/i.test(t) ? t : null; };
  out[c.iso3] = {
    wikipedia,
    summary: paragraphs,
    timeline: dated.map((e, i) => [e, i]).sort(([a, i], [b, j]) => a.year - b.year || i - j).map(([{ when, text }]) => ({ when, text })),
    conflicts: conflicts.map(({ when, text }) => ({ when, text })),
    government: {
      type: field(g["Government type"]),
      capital: field(g.Capital?.name),
      independence: field(g.Independence),
      constitution: field(g.Constitution?.history),
      status: field(g["Dependency status"]),
      holiday: field(g["National holiday"]),
    },
  };
}
writeFileSync("lib/data/history.json", `{\n${Object.entries(out).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}`);
console.log(Object.keys(out).length, "written; not in the Factbook:", missing.join(", "));
