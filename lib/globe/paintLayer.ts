import type { ImageryLayer, ImageryProvider } from "cesium";
import type { Position } from "geojson";
import { borderLines, type Country } from "@/lib/countries";
import type { CesiumNS } from "./loadCesium";

const SIZE = 512;
export interface Paint { fill?: string; stroke?: string; width?: number; glow?: string }

const lineCache = new WeakMap<Country, Position[][]>();
function linesOf(c: Country) {
  let l = lineCache.get(c);
  if (!l) lineCache.set(c, (l = borderLines(c)));
  return l;
}

/**
 * An imagery layer that paints places from the border data. Tiles are drawn on demand, so
 * shapes stay sharp at every zoom and no tile server is needed. Unpainted ground is clear.
 */
export function paintLayer(C: CesiumNS, places: Country[], paint: (c: Country) => Paint | null, alpha = 1): ImageryLayer {
  const tilingScheme = new C.GeographicTilingScheme();
  const provider = {
    rectangle: tilingScheme.rectangle, tilingScheme, tileWidth: SIZE, tileHeight: SIZE, minimumLevel: 0, maximumLevel: 13,
    tileDiscardPolicy: undefined, errorEvent: new C.Event(), credit: undefined, proxy: undefined, hasAlphaChannel: true,
    getTileCredits: () => [], pickFeatures: () => undefined,
    requestImage: async (x: number, y: number, level: number) => {
      const r = tilingScheme.tileXYToRectangle(x, y, level);
      const [w, s, e, n] = [r.west, r.south, r.east, r.north].map(C.Math.toDegrees);
      const k = SIZE / (e - w);
      const pad = 14 / k; // room for a neighbor tile's line and glow
      const near = (b: number[]) => b[0] <= e + pad && b[2] >= w - pad && b[1] <= n + pad && b[3] >= s - pad;
      const canvas = document.createElement("canvas");
      if (!places.some((c) => c.boxes.some(near))) { canvas.width = canvas.height = 1; return canvas; } // open sea
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext("2d")!;
      const trace = (line: Position[]) => line.forEach(([lon, lat], i) => ctx[i ? "lineTo" : "moveTo"]((lon - w) * k, (n - lat) * k));
      ctx.lineJoin = "round";
      for (const c of places) {
        if (!c.boxes.some(near)) continue;
        const p = paint(c);
        if (!p) continue;
        if (p.fill) {
          ctx.beginPath();
          c.polygons.forEach((poly, i) => { if (near(c.boxes[i])) for (const ring of poly) { trace(ring); ctx.closePath(); } });
          ctx.fillStyle = p.fill;
          ctx.fill("evenodd");
        }
        if (p.stroke) {
          ctx.beginPath();
          linesOf(c).forEach(trace);
          ctx.strokeStyle = p.stroke;
          ctx.lineWidth = p.width ?? 1;
          if (p.glow) { ctx.shadowColor = p.glow; ctx.shadowBlur = 8; ctx.stroke(); }
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      return canvas;
    },
  };
  return new C.ImageryLayer(provider as unknown as ImageryProvider, { alpha });
}
