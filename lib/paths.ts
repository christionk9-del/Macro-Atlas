// The hosted demo is a folder of static files. It has no server, so it reads saved data
// files instead of the API routes. The normal Next.js app leaves NEXT_PUBLIC_STATIC unset.
export const IS_STATIC = process.env.NEXT_PUBLIC_STATIC === "1";

export const paths = {
  cesium: IS_STATIC ? "./cesium/" : "/cesium/",
  countries: IS_STATIC ? "./data/countries.json" : "/data/countries.geojson",
  history: (iso3: string) => (IS_STATIC ? "./data/history.json" : `/api/history/${iso3}`),
  demographics: (iso3: string) => (IS_STATIC ? "./data/demographics.json" : `/api/demographics/${iso3}`),
  states: IS_STATIC ? "./data/states.json" : "/data/states.geojson",
  earth: (when: "night" | "day") => (IS_STATIC ? `./${when}.jpg` : `/earth/${when}.jpg`),
  economy: IS_STATIC ? "./data/economy.json" : "/api/economy",
  capitals: IS_STATIC ? "./data/capitals.json" : "/data/capitals.json",
  crime: IS_STATIC ? "./data/crime.json" : "/data/crime.json",
  homes: IS_STATIC ? "./data/homes.json" : "/data/homes.json",
  trend: IS_STATIC ? "./data/trend.json" : "/data/trend.json",
  markets: IS_STATIC ? "./data/markets.json" : "/data/markets.json",
  start: IS_STATIC ? "./data/start.json" : "/data/start.json",
  housing: IS_STATIC ? "./data/housing.json" : "/api/housing",
  series: (id: string) => (IS_STATIC ? `./data/${id}.json` : `/api/series/${id}`),
};

let flags: Record<string, string> = {};
/** The demo keeps all flags in one file, as small pictures. */
export async function loadFlags() {
  if (!IS_STATIC) return;
  flags = await fetch("./data/flags.json").then((r) => r.json()).catch(() => ({}));
}
export function flagUrl(iso2: string): string | null {
  if (!IS_STATIC) return `/flags/${iso2}.svg`;
  return flags[iso2] ? `data:image/webp;base64,${flags[iso2]}` : null;
}
