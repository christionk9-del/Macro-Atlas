// Slims Natural Earth's 1:50m countries file down to what the app uses.
// Usage: node scripts/build-countries.mjs path/to/ne_50m_admin_0_countries.geojson
// Source: https://github.com/nvkelso/natural-earth-vector (public domain)
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const src = process.argv[2];
if (!src) throw new Error("Pass the path to ne_50m_admin_0_countries.geojson");
const fc = JSON.parse(readFileSync(src, "utf8"));

// Natural Earth uses its own codes for a few places. The World Bank uses XKX for Kosovo.
// Australia's two tiny ocean territories otherwise share the code AUS.
const ISO3 = { KOS: "XKX", IOA: "IOA", ATC: "ATC" };
const ISO2 = { KOS: "xk" };

const NAMES = { USA: "United States" };

const round = (n) => Math.round(n * 1000) / 1000;
const ring = (r) => {
  const out = [];
  for (const [x, y] of r) {
    const p = [round(x), round(y)];
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  return out;
};

// Antarctica has no economy to show, so it stays off the map.
const features = fc.features.filter((f) => f.properties.ADM0_A3 !== "ATA").map(({ properties: p, geometry: g }) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const iso3 = ISO3[p.ADM0_A3] ?? (p.ISO_A3_EH !== "-99" ? p.ISO_A3_EH : p.ADM0_A3);
  const iso2 = ISO2[p.ADM0_A3] ?? (p.ISO_A2_EH !== "-99" ? p.ISO_A2_EH.toLowerCase() : null);
  return {
    type: "Feature",
    properties: {
      iso3, iso2,
      name: NAMES[p.ADM0_A3] ?? (p.NAME.includes(".") ? p.NAME_LONG : p.NAME),
      region: p.SUBREGION,
      color: p.MAPCOLOR7,
      label: [round(p.LABEL_X), round(p.LABEL_Y)],
      minZoom: p.MIN_LABEL,
    },
    geometry: {
      type: "MultiPolygon",
      coordinates: polys.map((poly) => poly.map(ring).filter((r) => r.length >= 4)).filter((poly) => poly.length),
    },
  };
});
// Capitals come from the history file, which takes them from the CIA World Factbook.
const history = existsSync("lib/data/history.json") ? JSON.parse(readFileSync("lib/data/history.json", "utf8")) : {};
for (const f of features) {
  const capital = history[f.properties.iso3]?.government?.capital?.replace(/\s*[(;,].*$/, "");
  if (capital && !/administered/.test(capital)) f.properties.capital = f.properties.iso3 === "USA" ? "Washington, D.C." : capital;
}
const seen = new Map();
for (const f of features) {
  const k = f.properties.iso3;
  if (seen.has(k)) console.warn(`duplicate code ${k}: ${seen.get(k)} / ${f.properties.name}`);
  seen.set(k, f.properties.name);
}
writeFileSync("public/data/countries.geojson", JSON.stringify({ type: "FeatureCollection", features }));
console.log(`${features.length} countries and territories written`);
