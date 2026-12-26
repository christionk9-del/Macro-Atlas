// Typical price-to-earnings ratio of each country's listed companies, from the yearly files that
// Aswath Damodaran of NYU Stern publishes (columns "Number of firms" and "median(Trailing PE)",
// saved in assets/markets). Each file comes out in early January, so it counts for the year that
// just ended. Files before January 2022 are left out: they use plain averages, or repeat a column.
import { readFileSync, writeFileSync } from "node:fs";

const FEWEST = 10; // companies. A median of a handful says little about a country.
const NAMES = { "Czech Republic": "Czechia", "Ivory Coast": "Côte d'Ivoire", Macau: "Macao", Macedonia: "North Macedonia", "Palestinian Authority": "Palestine", "Trinidad & Tobago": "Trinidad and Tobago", "Turks & Caicos Islands": "Turks and Caicos Islands" };
const ids = {};
for (const { properties: p } of JSON.parse(readFileSync("public/data/countries.geojson", "utf8")).features) ids[p.name] = p.iso3;

const values = {}, unknown = new Set();
for (const line of readFileSync("assets/markets/nyu-pe-by-country.csv", "utf8").trim().split("\n").slice(1)) {
  const [country, year, companies, pe] = line.split(",");
  if (country === "Global" || country === "All countries") continue;
  const id = ids[NAMES[country] ?? country];
  if (!id) unknown.add(country);
  else if (Number(companies) >= FEWEST && Number(pe) > 0) (values[id] ??= []).push([Number(year), Number(pe)]);
}
writeFileSync("lib/data/pe.json", JSON.stringify({
  metricId: "pe", saved: new Date().toISOString().slice(0, 10),
  country: { name: "Aswath Damodaran, NYU Stern", url: "https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/countrystats.html" }, values,
}));
console.log(Object.keys(values).length, "countries. Not on the map:", [...unknown].join(", "));
