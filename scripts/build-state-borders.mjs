// Writes public/data/states.geojson from us-atlas (US Census Bureau, public domain).
import { readFileSync, writeFileSync } from "node:fs";
import { feature, neighbors } from "topojson-client";

const topo = JSON.parse(readFileSync("node_modules/us-atlas/states-10m.json", "utf8"));
// name, postal code, capital, region
export const STATES = `Alabama AL Montgomery South|Alaska AK Juneau West|Arizona AZ Phoenix West|Arkansas AR Little_Rock South|California CA Sacramento West|Colorado CO Denver West|Connecticut CT Hartford Northeast|Delaware DE Dover South|District_of_Columbia DC - South|Florida FL Tallahassee South|Georgia GA Atlanta South|Hawaii HI Honolulu West|Idaho ID Boise West|Illinois IL Springfield Midwest|Indiana IN Indianapolis Midwest|Iowa IA Des_Moines Midwest|Kansas KS Topeka Midwest|Kentucky KY Frankfort South|Louisiana LA Baton_Rouge South|Maine ME Augusta Northeast|Maryland MD Annapolis South|Massachusetts MA Boston Northeast|Michigan MI Lansing Midwest|Minnesota MN Saint_Paul Midwest|Mississippi MS Jackson South|Missouri MO Jefferson_City Midwest|Montana MT Helena West|Nebraska NE Lincoln Midwest|Nevada NV Carson_City West|New_Hampshire NH Concord Northeast|New_Jersey NJ Trenton Northeast|New_Mexico NM Santa_Fe West|New_York NY Albany Northeast|North_Carolina NC Raleigh South|North_Dakota ND Bismarck Midwest|Ohio OH Columbus Midwest|Oklahoma OK Oklahoma_City South|Oregon OR Salem West|Pennsylvania PA Harrisburg Northeast|Rhode_Island RI Providence Northeast|South_Carolina SC Columbia South|South_Dakota SD Pierre Midwest|Tennessee TN Nashville South|Texas TX Austin South|Utah UT Salt_Lake_City West|Vermont VT Montpelier Northeast|Virginia VA Richmond South|Washington WA Olympia West|West_Virginia WV Charleston South|Wisconsin WI Madison Midwest|Wyoming WY Cheyenne West`
  .split("|").map((row) => { const [name, code, capital, region] = row.split(" ").map((x) => x.replaceAll("_", " ")); return { name, code, capital: capital === "-" ? null : capital, region }; });

const geoms = topo.objects.states.geometries.filter((g) => STATES.some((s) => s.name === g.properties.name));
const near = neighbors(geoms);
const colors = [];
near.forEach((list, i) => { const used = new Set(list.map((j) => colors[j])); colors[i] = [1, 2, 3, 4, 5, 6, 7].map((k) => ((k + i) % 7) + 1).find((k) => !used.has(k)); });

const round = (n) => Math.round(n * 1000) / 1000;
const area = (r) => Math.abs(r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return a + x * v - u * y; }, 0)) / 2;
const middle = (r) => { let [a, cx, cy] = [0, 0, 0]; r.forEach(([x, y], i) => { const [u, v] = r[(i + 1) % r.length]; const k = x * v - u * y; a += k; cx += (x + u) * k; cy += (y + v) * k; }); return [round(cx / (3 * a)), round(cy / (3 * a))]; };
const LABELS = { MI: [-84.7, 43.4], LA: [-92.3, 31.0], HI: [-157.9, 20.9], FL: [-81.7, 28.2], MD: [-76.8, 39.2], AK: [-152.5, 64.4], ID: [-114.4, 43.6], MA: [-71.9, 42.3] };
const features = geoms.map((g, i) => {
  const f = feature(topo, g);
  const s = STATES.find((x) => x.name === g.properties.name);
  const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map((p) => p.map((r) => r.map(([x, y]) => [round(x), round(y)])));
  const big = polys.reduce((a, b) => (area(b[0]) > area(a[0]) ? b : a));
  return { type: "Feature", properties: { iso3: `US-${s.code}`, iso2: `us-${s.code.toLowerCase()}`, name: s.name, capital: s.capital ?? undefined, region: s.region, color: colors[i], label: LABELS[s.code] ?? middle(big[0]), minZoom: 4 }, geometry: { type: "MultiPolygon", coordinates: polys } };
});
writeFileSync("public/data/states.geojson", `{"type":"FeatureCollection","features":[\n${features.map((f) => JSON.stringify(f)).join(",\n")}\n]}`);
console.log(features.length, "states written");
