// Writes lib/data/places.json: every place without its borders, for the written pages and the sitemap.
import { readFileSync, writeFileSync } from "node:fs";

const read = (file, kind) => JSON.parse(readFileSync(`public/data/${file}.geojson`, "utf8")).features
  .map(({ properties: { iso3, iso2, name, region, capital } }) => ({ iso3, iso2, name, region, capital, kind }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));
const places = [...read("countries", "country"), ...read("states", "state")];
writeFileSync("lib/data/places.json", `[\n${places.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
console.log(places.length, "places written");
