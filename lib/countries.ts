import { paths } from "./paths";
import type { Feature, FeatureCollection, MultiPolygon, Position } from "geojson";

export type Kind = "country" | "state";

export interface CountryProps {
  /** ISO 3166 alpha-3, or "US-TX" for a state. */
  iso3: string;
  /** Flag file name. */
  iso2: string | null;
  capital?: string;
  name: string;
  region: string;
  /** Natural Earth's map color, 1 to 7: neighbors never share one. */
  color: number;
  label: [number, number];
  minZoom: number;
}
/** west, south, east, north in degrees */
export type BBox = [number, number, number, number];

export interface Country extends CountryProps {
  kind: Kind;
  polygons: Position[][][];
  boxes: BBox[];
  /** Bounds of the biggest landmass, so France flies to Europe and not to French Guiana. */
  mainBox: BBox;
}

function boxOf(ring: Position[]): BBox {
  let [w, s, e, n] = [180, 90, -180, -90];
  for (const [x, y] of ring) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

const area = ([w, s, e, n]: BBox) => (e - w) * (n - s) * Math.cos((((s + n) / 2) * Math.PI) / 180);

export const loadCountries = () => load(paths.countries, "country");
export const loadStates = () => load(paths.states, "state");

async function load(url: string, kind: Kind): Promise<Country[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not load country borders");
  const fc = (await res.json()) as FeatureCollection<MultiPolygon, CountryProps>;
  return fc.features.map((f: Feature<MultiPolygon, CountryProps>) => {
    const polygons = f.geometry.coordinates;
    const boxes = polygons.map((p) => boxOf(p[0]));
    const mainBox = boxes.reduce((a, b) => (area(b) > area(a) ? b : a));
    return { ...f.properties, kind, polygons, boxes, mainBox };
  });
}

function inRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The country at a point. Holes count, so Lesotho is not South Africa. */
export function countryAt(countries: Country[], lon: number, lat: number): Country | null {
  for (const c of countries) {
    for (let i = 0; i < c.polygons.length; i++) {
      const [w, s, e, n] = c.boxes[i];
      if (lon < w || lon > e || lat < s || lat > n) continue;
      const [outer, ...holes] = c.polygons[i];
      if (inRing(lon, lat, outer) && !holes.some((h) => inRing(lon, lat, h))) return c;
    }
  }
  return null;
}

/** Borders as open lines, minus the seams that only exist where the flat map was cut. */
export function borderLines(c: Country): Position[][] {
  const seam = (a: Position, b: Position) =>
    (Math.abs(a[0]) > 179.9 && Math.abs(b[0]) > 179.9) || (a[1] < -89 && b[1] < -89);
  const lines: Position[][] = [];
  for (const ring of c.polygons.flat()) {
    let line: Position[] = [ring[0]];
    for (let i = 1; i < ring.length; i++) {
      if (seam(ring[i - 1], ring[i])) {
        if (line.length > 1) lines.push(line);
        line = [ring[i]];
      } else line.push(ring[i]);
    }
    if (line.length > 1) lines.push(line);
  }
  return lines;
}
