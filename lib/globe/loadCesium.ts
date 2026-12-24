import { paths } from "@/lib/paths";

export type CesiumNS = typeof import("cesium");
declare global {
  interface Window { Cesium?: CesiumNS; CESIUM_BASE_URL?: string }
}

let pending: Promise<CesiumNS> | null = null;

/** Loads Cesium's prebuilt file from /public. It never goes through the bundler. */
export function loadCesium(): Promise<CesiumNS> {
  if (window.Cesium) return Promise.resolve(window.Cesium);
  pending ??= new Promise((resolve, reject) => {
    window.CESIUM_BASE_URL = paths.cesium;
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `${paths.cesium}Widgets/widgets.css`;
    document.head.append(css);
    const js = document.createElement("script");
    js.src = `${paths.cesium}Cesium.js`;
    js.onload = () => resolve(window.Cesium!);
    js.onerror = () => reject(new Error("Cesium is missing. Run npm install again to copy it into /public."));
    document.head.append(js);
  });
  return pending;
}
