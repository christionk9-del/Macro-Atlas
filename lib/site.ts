import type { CountryProps, Kind } from "./countries";

/** The address search engines should keep. Vercel sends macromaps.tech here. */
export const SITE = "https://www.macromaps.tech";

export const slugOf = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type Named = Pick<CountryProps, "name"> & { kind: Kind };
/** The written page for a place. */
export const pageOf = (p: Named) => `${p.kind === "state" ? "/us" : "/country"}/${slugOf(p.name)}`;
/** The globe with a place open. */
export const globeOf = (p: Named) => `/?${p.kind}=${slugOf(p.name)}`;
export const rankingOf = (metricId: string, kind: Kind) => `/rankings/${kind === "state" ? "us/" : ""}${metricId}`;
