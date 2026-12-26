// Typical price-to-earnings ratio of each country's listed companies, from the yearly files that
// Aswath Damodaran of NYU Stern publishes (columns "Number of firms" and "median(Trailing PE)",
// saved in assets/markets). Each file comes out in early January, so it counts for the year that
// just ended. Files before January 2022 are left out: they use plain averages, or repeat a column.
import { readFileSync, writeFileSync } from "node:fs";
import { peFigures } from "../lib/marketSums.ts";

const ids = {};
for (const { properties: p } of JSON.parse(readFileSync("public/data/countries.geojson", "utf8")).features) ids[p.name] = p.iso3;

const values = {}, years = {};
for (const line of readFileSync("assets/markets/nyu-pe-by-country.csv", "utf8").trim().split("\n").slice(1)) {
  const [country, year, companies, pe] = line.split(",");
  (years[year] ??= []).push({ country, companies: Number(companies), pe: Number(pe) });
}
for (const [year, rows] of Object.entries(years)) for (const [id, pe] of Object.entries(peFigures(rows, (name) => ids[name]))) (values[id] ??= []).push([Number(year), pe]);
writeFileSync("lib/data/pe.json", JSON.stringify({
  metricId: "pe", latest: true, saved: new Date().toISOString().slice(0, 10),
  country: { name: "Aswath Damodaran, NYU Stern", url: "https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/countrystats.html" }, values,
}));
console.log(Object.keys(values).length, "countries");
