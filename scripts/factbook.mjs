// Reads a factbook.json clone and matches its pages to the countries on the map.
//   git clone --depth 1 https://github.com/factbook/factbook.json
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Pass the path to a factbook.json clone");
export const countries = JSON.parse(readFileSync("public/data/countries.geojson", "utf8")).features.map((f) => f.properties);

// Factbook file codes for places the two sources name differently.
const FILES = {
  VAT: ["vt"], FSM: ["fm"], VIR: ["vq"], SGS: ["sx"], SHN: ["sh"], FLK: ["fk"], STP: ["tp"], CUW: ["uc"],
  PSE: ["we", "gz"], GMB: ["ga"], WLF: ["wf"], MAF: ["rn"], BLM: ["tb"], FRO: ["fo"], COG: ["cf"], MAC: ["mc"],
  MMR: ["bm"], BHS: ["bf"], HMD: ["hm"],
};

export const text = (html) =>
  (html ?? "")
    .replace(/<\/p>|<br\s*\/?>\s*<br\s*\/?>/gi, "\n").replace(/<br\s*\/?>/gi, "; ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&[lr]squo;|&#39;|&rsquo;/g, "'").replace(/&[lr]dquo;|&quot;/g, '"')
    .replace(/&([aeiou])(acute|grave|uml|circ|tilde);/gi, (_, c, m) =>
      (c + { acute: "\u0301", grave: "\u0300", uml: "\u0308", circ: "\u0302", tilde: "\u0303" }[m.toLowerCase()]).normalize("NFC"))
    .replace(/&ccedil;/g, "\u00e7").replace(/&ndash;/g, "\u2013").replace(/&mdash;/g, "\u2014")
    .replace(/[^\S\n]+/g, " ").replace(/ ?\n\s*/g, "\n").trim();

const files = new Map();
for (const region of readdirSync(root)) {
  const dir = join(root, region);
  if (region.startsWith(".") || ["meta", "oceans", "world"].includes(region) || !statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir)) if (f.endsWith(".json")) files.set(f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), "utf8")));
}
const byName = new Map();
for (const [code, d] of files) {
  const n = d.Government?.["Country name"] ?? {};
  for (const k of ["conventional short form", "conventional long form"]) {
    const name = text(n[k]?.text).toLowerCase();
    if (name && name !== "none") byName.set(name, code);
  }
}

/** The Factbook pages for a map country: usually one, two for Palestine, none for a few places. */
export function pagesFor(c) {
  const code = byName.get(c.name.toLowerCase());
  return (FILES[c.iso3] ?? (code ? [code] : [])).map((k) => files.get(k));
}
