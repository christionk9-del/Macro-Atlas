// Copies Cesium's prebuilt runtime and the flag SVGs into /public.
// Both folders are generated on install, so they are not committed.
import { cpSync, existsSync, rmSync } from "node:fs";

const jobs = [
  ["node_modules/cesium/Build/Cesium", "public/cesium"],
  ["node_modules/flag-icons/flags/4x3", "public/flags"],
];
for (const [from, to] of jobs) {
  if (!existsSync(from)) {
    console.warn(`copy-assets: ${from} not found yet, skipping`);
    continue;
  }
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  console.log(`copy-assets: ${to} ready`);
}

// US state flags come as React components, so each one is drawn to an SVG file.
const states = "node_modules/us-state-flags/src/components/flags";
if (existsSync(states) && existsSync("public/flags")) {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { readFileSync, readdirSync, writeFileSync, mkdtempSync } = await import("node:fs");
  // The package is written as modules without saying so, so the files are loaded from a folder that does.
  const dir = mkdtempSync("node_modules/.flags-");
  writeFileSync(`${dir}/package.json`, '{"type":"module"}');
  let n = 0;
  for (const f of readdirSync(states).filter((x) => /^Flag[A-Z]{2}\.js$/.test(x))) {
    writeFileSync(`${dir}/${f}`, readFileSync(`${states}/${f}`));
    const { default: Flag } = await import(new URL(`../${dir}/${f}`, import.meta.url).href);
    const svg = renderToStaticMarkup(createElement(Flag)).replace(/^<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"');
    writeFileSync(`public/flags/us-${f.slice(4, 6).toLowerCase()}.svg`, svg);
    n++;
  }
  rmSync(dir, { recursive: true, force: true });
  console.log(`copy-assets: ${n} state flags ready`);
}
