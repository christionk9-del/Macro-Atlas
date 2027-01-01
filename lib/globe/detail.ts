import type { ImageryLayer, ImageryProvider, TerrainProvider } from "cesium";
import type { Country } from "@/lib/countries";
import type { CesiumNS } from "./loadCesium";

// Free, official pictures and heights for close-up views. None needs a key. Each visitor's browser
// asks for only the tiles on its screen, and the credits below are a condition of using them.
const SATELLITE = {
  url: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
  // Only the 2016 layer is CC BY 4.0. Later years do not allow commercial use.
  credit: '<a href="https://cloudless.eox.at" target="_blank">EOxCloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 &amp; 2017), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank">CC BY 4.0</a>',
};
const US_AERIAL = {
  url: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}",
  credit: '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map" target="_blank">USGS The National Map</a>',
};
const LIGHTS = {
  url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png",
  credit: '<a href="https://www.earthdata.nasa.gov/gibs" target="_blank">NASA GIBS</a> night lights 2016',
};
const HEIGHTS = {
  url: (x: number, y: number, z: number) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
  credit: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank">Terrain Tiles</a>',
};

/** One canvas, used again and again: phones run out of canvas memory if every tile makes its own. */
const scratch = (size: number) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  return canvas.getContext("2d", { willReadFrequently: true })!;
};
type Picture = ImageBitmap | HTMLImageElement | HTMLCanvasElement;
/** Redraws each tile pixel by pixel. Tiles that fail `keep` stay clear, and the server is not asked. */
function rework(C: CesiumNS, source: { url: string; credit: string }, maximumLevel: number,
  pixel: (d: Uint8ClampedArray, i: number) => void, keep: (x: number, y: number, level: number) => boolean = () => true): ImageryProvider {
  const provider = new C.UrlTemplateImageryProvider({ url: source.url, maximumLevel, credit: new C.Credit(source.credit, true) });
  const ask = provider.requestImage.bind(provider);
  const clear = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const ctx = scratch(256);
  provider.requestImage = (x, y, level, request) => {
    if (!keep(x, y, level)) return Promise.resolve(clear) as ReturnType<typeof ask>;
    return ask(x, y, level, request)?.then((image): Picture | Promise<ImageBitmap> => {
      const picture = image as Picture;
      const size = picture.width;
      if (ctx.canvas.width !== size) ctx.canvas.width = ctx.canvas.height = size;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(picture, 0, 0);
      const data = ctx.getImageData(0, 0, size, size);
      for (let i = 0; i < data.data.length; i += 4) pixel(data.data, i);
      if (!(picture instanceof ImageBitmap)) { // older browsers, where Cesium does not use bitmaps
        const out = Object.assign(document.createElement("canvas"), { width: size, height: size });
        out.getContext("2d")!.putImageData(data, 0, 0);
        return out;
      }
      // Cesium's bitmaps are already upside down, as it wants them, so the copy is left that way.
      picture.close();
      return createImageBitmap(data, { premultiplyAlpha: "none" });
    }) as ReturnType<typeof ask>;
  };
  return provider;
}

/** The whole world at about 10 m a pixel. */
export const satellite = (C: CesiumNS): ImageryLayer => new C.ImageryLayer(new C.UrlTemplateImageryProvider({
  url: SATELLITE.url, maximumLevel: 14, credit: new C.Credit(SATELLITE.credit, true),
}));

/** Aerial photographs of the United States at about 1 m a pixel, from close up only. */
export function usAerial(C: CesiumNS, states: Country[]): ImageryLayer {
  const scheme = new C.WebMercatorTilingScheme();
  const boxes = states.flatMap((s) => s.boxes);
  return new C.ImageryLayer(rework(C, US_AERIAL, 16,
    // Ground outside the US arrives as plain white.
    (d, i) => { if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) d[i + 3] = 0; },
    (x, y, level) => {
      if (level < 11) return false;
      const r = scheme.tileXYToRectangle(x, y, level);
      const [w, s, e, n] = [r.west, r.south, r.east, r.north].map(C.Math.toDegrees);
      return boxes.some((b) => b[0] <= e && b[2] >= w && b[1] <= n && b[3] >= s);
    }));
}

/** City lights alone, in the same warm color as the night picture. */
export const cityLights = (C: CesiumNS): ImageryLayer => new C.ImageryLayer(rework(C, LIGHTS, 8, (d, i) => {
  const light = Math.max(0, Math.min(1, (d[i] * 0.6 + d[i + 1] * 0.4 - 45) / 190)); // unlit land is about 25
  [d[i], d[i + 1], d[i + 2], d[i + 3]] = [255, 205, 130, light * 235];
}));

/** Real mountains and valleys at true scale. The sea floor is raised to sea level. */
export function terrain(C: CesiumNS): TerrainProvider {
  const [SIZE, TILE, COARSEST, DEEPEST] = [129, 256, 6, 13]; // more heights from each file means fewer files
  const ctx = scratch(TILE);
  // Heights belong to the middle of each pixel, but tiles must meet at their edges. So each point is the
  // mean of the pixels beside it, and an edge carries on the slope: [pixel, next pixel, share of the first].
  const between = Array.from({ length: SIZE }, (_, i): [number, number, number] =>
    i === 0 ? [0, 1, 1.5] : i === SIZE - 1 ? [TILE - 1, TILE - 2, 1.5] : [2 * i - 1, 2 * i, 0.5]);
  let asking = 0;
  const provider = new C.CustomHeightmapTerrainProvider({
    width: SIZE, height: SIZE, tilingScheme: new C.WebMercatorTilingScheme(), credit: new C.Credit(HEIGHTS.credit, true),
    // Saying "not now" makes Cesium ask again for what is on screen by then. Without a limit, heights
    // for places already flown past hold up the pictures on a slow connection.
    callback: (x, y, level) => {
      if (asking >= 6) return undefined as unknown as Float32Array;
      asking++;
      return read(x, y, level).finally(() => { asking--; });
    },
  });
  async function read(x: number, y: number, level: number) {
    const heights = new Float32Array(SIZE * SIZE);
    // Hills cannot be seen from this far, and skipping them reaches the ground sooner.
    if (level < COARSEST) return heights;
    const res = await fetch(HEIGHTS.url(x, y, level));
    if (!res.ok) throw new Error("Terrain did not load"); // Cesium stretches the tile above it, flat at worst
    const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    ctx.drawImage(image, 0, 0);
    image.close();
    const { data } = ctx.getImageData(0, 0, TILE, TILE);
    const height = (x: number, y: number) => {
      const p = (y * TILE + x) * 4;
      return data[p] * 256 + data[p + 1] + data[p + 2] / 256 - 32768;
    };
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const [x0, x1, x] = between[i], [y0, y1, y] = between[j];
      const [top, bottom] = [height(x0, y0) * x + height(x1, y0) * (1 - x), height(x0, y1) * x + height(x1, y1) * (1 - x)];
      heights[j * SIZE + i] = Math.max(0, top * y + bottom * (1 - y));
    }
    return heights;
  }
  provider.getTileDataAvailable = (_x, _y, level) => level <= DEEPEST;
  return provider;
}
