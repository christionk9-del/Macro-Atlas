// Builds the hosted demo into /dist: the same app as static files, with saved data in place
// of the API routes.
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import sharp from "sharp";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/data", { recursive: true });

await build({
  stdin: {
    contents: `import { createRoot } from "react-dom/client"; import { Atlas } from "@/components/Atlas";
      createRoot(document.getElementById("root")).render(<Atlas />);`,
    resolveDir: ".", loader: "tsx",
  },
  bundle: true, minify: true, format: "iife", target: "es2022", outfile: "dist/app.js", jsx: "automatic",
  define: {
    "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_STATIC": '"1"',
    "process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY": '""', "process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN": '""',
  },
});

const font = "inter-latin-wght-normal.woff2";
cpSync(`node_modules/@fontsource-variable/inter/files/${font}`, `dist/${font}`);
writeFileSync("app/.static.css", readFileSync("app/globals.css", "utf8").replace(
  /@import "@fontsource[^;]+;/, ""));
execSync("npx @tailwindcss/cli -i app/.static.css -o dist/app.css --minify", { stdio: "ignore" });
rmSync("app/.static.css");
writeFileSync("dist/app.css", `@font-face{font-family:"Inter Variable";src:url(./${font}) format("woff2");font-weight:100 900;font-display:swap}`
  + readFileSync("dist/app.css", "utf8"));

const C = "public/cesium";
// Engine only: Cesium's widget library builds code from strings, which hosted pages block.
await build({
  stdin: { contents: `export * from "@cesium/engine"`, resolveDir: "." },
  bundle: true, minify: true, format: "iife", globalName: "Cesium", target: "es2022",
  outfile: "dist/cesium/Cesium.js", loader: { ".wasm": "file" }, logLevel: "error",
});
cpSync(`${C}/Workers`, "dist/cesium/Workers", { recursive: true });
for (const p of ["Widgets/widgets.css", "Assets/approximateTerrainHeights.json", "Assets/Images/ion-credit.png",
  // Star positions for 2026 onward; Cesium only asks for the current period.
  "Assets/IAU2006_XYS/IAU2006_XYS_18.json", "Assets/IAU2006_XYS/IAU2006_XYS_19.json"]) cpSync(`${C}/${p}`, `dist/cesium/${p}`, { recursive: true });
cpSync("public/earth", "dist", { recursive: true });

const fc = JSON.parse(readFileSync("public/data/countries.geojson", "utf8"));
writeFileSync("dist/data/countries.json",
  `{"type":"FeatureCollection","features":[\n${fc.features.map((f) => JSON.stringify(f)).join(",\n")}\n]}`);
cpSync("lib/data/history.json", "dist/data/history.json");
cpSync("lib/data/demographics.json", "dist/data/demographics.json");
const flags = {};
const flag = async (iso2) => {
  const file = `public/flags/${iso2}.svg`;
  if (iso2 && existsSync(file)) flags[iso2] = (await sharp(readFileSync(file), { density: 60 }).resize(120, 90, { fit: "inside" }).webp({ quality: 82 }).toBuffer()).toString("base64");
};
for (const { properties: p } of fc.features) await flag(p.iso2);
cpSync("lib/data/economy.json", "dist/data/economy.json");
for (const f of ["housing", "house-prices", "homicide", "violent-crime", "property-crime", "home-price", "pe", "rent", "corruption", "rule-of-law"]) cpSync(`lib/data/${f}.json`, `dist/data/${f}.json`);
for (const f of ["markets", "capitals", "crime", "start", "homes", "trend"]) cpSync(`public/data/${f}.json`, `dist/data/${f}.json`);
for (const f of ["extras.js", "extras.css"]) cpSync(`public/${f}`, `dist/${f}`);
const states = JSON.parse(readFileSync("public/data/states.geojson", "utf8"));
writeFileSync("dist/data/states.json", readFileSync("public/data/states.geojson"));
for (const { properties: p } of states.features) {
  await flag(p.iso2);
}
writeFileSync("dist/data/flags.json", JSON.stringify(flags));
for (const [id, series] of Object.entries(JSON.parse(readFileSync("lib/data/series.json", "utf8")))) {
  writeFileSync(`dist/data/${id}.json`, JSON.stringify(series));
}

writeFileSync("dist/data/policy-rate.json", readFileSync("lib/data/policy-rate.json"));
writeFileSync("dist/data/government-debt.json", JSON.stringify(JSON.parse(readFileSync("lib/data/government-debt.json", "utf8")).series));

writeFileSync("dist/index.html", `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Macro Atlas</title>
<meta name="claude:search" content="Macro Atlas is an interactive 3D globe at night, with glowing borders and city lights, for exploring countries and US states. Pick a place to start from a question or the news, see its economy, markets, real estate, crime, demographics and history, compare two eras such as Japan in 1980 and China in 2010, set price alerts, color the map by GDP, inflation or population, play the years from 1990 to 2025, and use rankings and side-by-side comparison. Also known as a world economy map, macro map or country data explorer.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="./app.css">
<link rel="stylesheet" href="./extras.css"></head>
<body class="font-sans antialiased"><div id="root"><p style="position:fixed;inset:0;display:grid;place-items:center;color:#93a1b8;font-size:14px">Loading the globe</p></div>
<script src="./extras.js"></script>
<script src="./app.js"></script></body></html>
`);
const count = readdirSync("dist", { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).length;
console.log(count, "files in dist");
