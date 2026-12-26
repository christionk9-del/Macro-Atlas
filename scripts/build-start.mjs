// Writes public/data/start.json: the saved headlines and the Trends list on the opening screen.
// Trends are picked from the saved market and housing files, so they move when those are refreshed.
import { readFileSync, writeFileSync } from "node:fs";
import { startTrends } from "../lib/marketSums.ts";
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const m = read("public/data/markets.json"), housing = read("lib/data/housing.json"), news = read("assets/news.json");
const names = Object.fromEntries(read("public/data/countries.geojson").features.map(({ properties: p }) => [p.iso3, p.name]));
const trends = startTrends(m, housing, (id) => names[id]);
writeFileSync("public/data/start.json", JSON.stringify({ news, trends }));
for (const t of trends) console.log(t.label, `${t.change}%`, t.at);
