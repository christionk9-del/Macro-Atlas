"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import type { Cartesian3, Cesium3DTileset, CesiumWidget, GroundPolylinePrimitive, ImageryLayer, ImageryProvider, TerrainProvider } from "cesium";
import { borderLines, countryAt, type Country } from "@/lib/countries";
import { loadCesium, type CesiumNS } from "@/lib/globe/loadCesium";
import { cityLights, satellite, terrain, usAerial } from "@/lib/globe/detail";
import { paintLayer } from "@/lib/globe/paintLayer";
import { IS_STATIC, paths } from "@/lib/paths";

export interface GlobeHandle {
  zoom: (factor: number) => void;
  home: () => void;
  /** Turns and tilts the 3D view around the middle of the screen, in degrees. */
  orbit: (turn: number, tilt: number) => void;
}
export interface GlobeProps {
  ref?: React.Ref<GlobeHandle>;
  countries: Country[];
  states: Country[];
  /** True while US states can be picked and colored. */
  showStates: boolean;
  /** Colors for the current map, or null for plain Earth. */
  colorOf: ((c: Country) => string | null) | null;
  day: boolean;
  /** Real terrain and a camera that tilts. */
  relief: boolean;
  selected: Country | null;
  hovered: Country | null;
  /** Changing this object flies to its place. */
  target: { place: Country } | null;
  spin: boolean;
  onHover: (c: Country | null) => void;
  onSelect: (c: Country) => void;
  onReady: () => void;
  /** The 3D view is still fetching much of its ground. */
  onLoading: (on: boolean) => void;
  onNotice: (message: string) => void;
}

interface Scene {
  C: CesiumNS;
  viewer: CesiumWidget;
  earth: Partial<Record<"night" | "day", ImageryLayer>>;
  /** Sharp pictures that fade in on the way down. */
  close: Partial<Record<"ground" | "aerial" | "lights", ImageryLayer>>;
  /** Close enough that a tint over the selected place would hide the ground. */
  near: boolean;
  flat: TerrainProvider;
  hills: TerrainProvider | null;
  map: ImageryLayer | null;
  borders: ImageryLayer | null;
  mark: ImageryLayer | null;
  tileset: Cesium3DTileset | null;
  tileLines: GroundPolylinePrimitive | null;
}

const GOOGLE_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
const IDLE_MS = 5000;
const SPIN_RATE = 0.03; // radians per second, about three and a half minutes a turn
const RADIUS = 6378137;
const CLOSEST = IS_STATIC ? 2e5 : 2e4; // meters, looking straight down
const CLOSEST_3D = 400;
/** Where 3D starts when nothing is picked: the Grand Canyon. */
const SHOWPIECE: [number, number] = [-112.11, 36.1];
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Globe(props: GlobeProps) {
  const host = useRef<HTMLDivElement>(null);
  const halo = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const star = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useImperativeHandle(props.ref, () => ({
    zoom(factor) {
      const ref = scene.current;
      if (!ref) return;
      if (latest.current.relief) return swing(ref, 0, 0, factor);
      const p = ref.viewer.camera.positionCartographic;
      const height = Math.min(Math.max(p.height * factor, CLOSEST), 4e7);
      ref.viewer.camera.flyTo({ destination: ref.C.Cartesian3.fromRadians(p.longitude, p.latitude, height), duration: calm() ? 0 : 0.45 });
    },
    home() {
      const ref = scene.current;
      if (!ref) return;
      const at = latest.current.selected?.label ?? [-95, 30];
      ref.viewer.camera.flyTo({ destination: ref.C.Cartesian3.fromDegrees(at[0], at[1] * 0.7, homeHeight(ref.viewer)), duration: calm() ? 0 : 1.4 });
    },
    orbit(turn, tilt) { if (scene.current) swing(scene.current, turn, tilt, 1); },
  }), []);

  useEffect(() => {
    let dead = false;
    let cleanup = () => {};
    (async () => {
      const C = await loadCesium();
      if (dead || !host.current) return;
      C.CreditDisplay.cesiumCredit = new C.Credit(`<a href="https://cesium.com/" target="_blank"><img src="${paths.cesium}Assets/Images/ion-credit.png" alt="Cesium ion"></a>`, true);
      const viewer = new C.CesiumWidget(host.current, {
        baseLayer: false, skyBox: false, skyAtmosphere: false,
        contextOptions: { webgl: { alpha: true } }, useBrowserRecommendedResolution: false,
      });
      viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 2) / (window.devicePixelRatio || 1);
      const s = viewer.scene;
      s.backgroundColor = C.Color.TRANSPARENT;
      if (s.sun) s.sun.show = false;
      if (s.moon) s.moon.show = false;
      s.globe.baseColor = C.Color.fromCssColorString("#081433");
      s.globe.showGroundAtmosphere = false;
      s.fog.enabled = false;
      const controls = s.screenSpaceCameraController;
      controls.minimumZoomDistance = CLOSEST;
      controls.maximumZoomDistance = 4e7;
      controls.enableTilt = false;
      viewer.camera.setView({ destination: C.Cartesian3.fromDegrees(-84, 22, homeHeight(viewer)) });

      const ref: Scene = { C, viewer, earth: {}, close: {}, near: false, flat: viewer.terrainProvider, hills: null, map: null, borders: null, mark: null, tileset: null, tileLines: null };
      scene.current = ref;
      showEarth(ref, latest.current);
      paintMap(ref, latest.current);
      paintBorders(ref, latest.current);
      paintMark(ref, latest.current);

      if (GOOGLE_KEY && !IS_STATIC) {
        C.createGooglePhotorealistic3DTileset({ key: GOOGLE_KEY, onlyUsingWithGoogleGeocoder: true }).then(
          (tileset) => {
            if (dead) return tileset.destroy();
            ref.tileset = s.primitives.add(tileset) as Cesium3DTileset;
            showEarth(ref, latest.current);
          },
          () => latest.current.onNotice("Google 3D Tiles did not load. Check the key, billing and Map Tiles API."),
        );
      }

      const canvas = s.canvas;
      let lastTouch = performance.now() - IDLE_MS;
      let down = false;
      const wake = () => { lastTouch = performance.now(); };
      const pick = (x: number, y: number) => {
        const spot = new C.Cartesian2(x, y);
        const ray = latest.current.relief && s.globe.show ? viewer.camera.getPickRay(spot) : undefined;
        const hit = (ray && s.globe.pick(ray, s)) ?? viewer.camera.pickEllipsoid(spot, s.globe.ellipsoid);
        if (!hit) return null;
        const g = C.Cartographic.fromCartesian(hit);
        const [lon, lat] = [C.Math.toDegrees(g.longitude), C.Math.toDegrees(g.latitude)];
        const { showStates, states, countries } = latest.current;
        return (showStates && countryAt(states, lon, lat)) || countryAt(countries, lon, lat);
      };
      // Moves are ignored while a button is down, so dragging never changes the panel.
      const onMove = (e: PointerEvent) => {
        wake();
        if (!down && e.pointerType !== "touch") latest.current.onHover(pick(e.offsetX, e.offsetY));
      };
      const onDown = () => { wake(); down = true; };
      const onUp = () => { wake(); down = false; };
      const onLeave = (e: PointerEvent) => { if (e.pointerType !== "touch") latest.current.onHover(null); };
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointerleave", onLeave);
      canvas.addEventListener("wheel", wake, { passive: true });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      viewer.screenSpaceEventHandler.setInputAction((e: { position: { x: number; y: number } }) => {
        const place = pick(e.position.x, e.position.y);
        if (place) latest.current.onSelect(place);
      }, C.ScreenSpaceEventType.LEFT_CLICK);

      let prev = performance.now();
      const stopSpin = s.preUpdate.addEventListener(() => {
        const now = performance.now();
        const dt = Math.min((now - prev) / 1000, 0.1);
        prev = now;
        fadeDetail(ref, latest.current);
        if (!latest.current.spin || down || now - lastTouch < IDLE_MS || viewer.camera.positionCartographic.height < 6e6) return;
        viewer.camera.rotate(C.Cartesian3.UNIT_Z, SPIN_RATE * dt);
      });
      const stopOverlay = s.postRender.addEventListener(() => placeOverlay(ref, latest.current, halo.current, pin.current, star.current));

      cleanup = () => {
        stopSpin();
        stopOverlay();
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        scene.current = null;
        viewer.destroy();
      };
      let loading = false;
      s.globe.tileLoadProgressEvent.addEventListener((left: number) => {
        const now = latest.current.relief && left > (loading ? 6 : 12);
        if (latest.current.relief && left <= 6) s.globe.preloadAncestors = true; // ready for zooming out
        if (now !== loading) latest.current.onLoading(loading = now);
      });
      latest.current.onReady();
    })().catch((err: Error) => { if (!dead) latest.current.onNotice(err.message); });
    return () => { dead = true; cleanup(); };
  }, []);

  const { colorOf, showStates, day, relief, selected, hovered, target, states } = props;
  useEffect(() => { if (scene.current) showEarth(scene.current, latest.current); }, [day, relief, colorOf]);
  const tilted = useRef(false);
  useEffect(() => {
    const ref = scene.current;
    if (!ref || tilted.current === relief) return;
    tilted.current = relief;
    setRelief(ref, relief);
    paintMark(ref, latest.current);
    if (relief) void visit(ref, latest.current.selected);
    else ref.viewer.camera.flyTo({ destination: above(ref, 2.5e6), duration: calm() ? 0 : 1.5 });
  }, [relief]);
  useEffect(() => { if (scene.current) paintMap(scene.current, latest.current); }, [colorOf, showStates, states]);
  useEffect(() => { if (scene.current) { paintBorders(scene.current, latest.current); paintMark(scene.current, latest.current); } }, [showStates, states]);
  useEffect(() => { if (scene.current) paintMark(scene.current, latest.current); }, [selected, hovered, colorOf]);

  useEffect(() => {
    const ref = scene.current;
    if (!ref || !target) return;
    const { place } = target;
    if (latest.current.relief) return void visit(ref, place);
    const [w, s, e, n] = place.mainBox;
    const span = Math.max((e - w) * Math.cos((((s + n) / 2) * Math.PI) / 180), n - s);
    const home = homeHeight(ref.viewer);
    const height = place.kind === "state"
      ? Math.min(Math.max(span * 6.5e5, 2.6e6), home)
      : Math.min(Math.max(span * 7e5, 7e6), home);
    // From far away, look from nearer the equator so the globe sits upright.
    const lean = 1 - 0.32 * Math.min(1, height / home);
    ref.viewer.camera.flyTo({
      destination: ref.C.Cartesian3.fromDegrees(place.label[0], place.label[1] * lean, height),
      duration: calm() ? 0 : 1.5,
    });
  }, [target]);

  const labeled = hovered ?? selected;
  return (
    <div className="globe-frame" aria-hidden="true">
      <div ref={host} className="absolute inset-0" />
      <div ref={halo} className="halo" />
      <div ref={pin} className="pin">
        {labeled && <><span>{labeled.name}</span><i /><b /></>}
      </div>
      <div ref={star} className="capital" style={{ opacity: 0 }}>
        {selected?.capital && <><svg viewBox="0 0 24 24"><path d="M12 1.800l3.100 6.700 7.300.900-5.400 5 1.450 7.200L12 18l-6.450 3.600L7 14.400l-5.400-5 7.300-.900z" /></svg><span>{selected.capital}</span></>}
      </div>
    </div>
  );
}

/** Camera height at which the whole globe fills about three quarters of the free space. */
function homeHeight(viewer: CesiumWidget) {
  const { clientWidth: w, clientHeight: h } = viewer.canvas;
  const free = Math.min(h - 150, window.innerWidth - (window.innerWidth > 760 ? 420 : 24));
  const fovy = (viewer.camera.frustum as { fovy?: number }).fovy ?? 1;
  const half = Math.atan(((free * 0.485) / (h / 2)) * Math.tan((w ? fovy : 1) / 2));
  return RADIUS / Math.sin(half) - RADIUS;
}

/** The point the camera looks at, or the point below it when it looks at the sky. */
function focus({ C, viewer }: Scene): Cartesian3 {
  const { camera, scene: s, canvas } = viewer;
  const ray = camera.getPickRay(new C.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2));
  const p = camera.positionCartographic;
  return (ray && s.globe.show ? s.globe.pick(ray, s) : undefined) ?? (ray && camera.pickEllipsoid(new C.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2)))
    ?? C.Cartesian3.fromRadians(p.longitude, p.latitude, 0);
}
function above(ref: Scene, height: number) {
  const g = ref.C.Cartographic.fromCartesian(focus(ref));
  return ref.C.Cartesian3.fromRadians(g.longitude, g.latitude, height);
}
/** Moves the camera around what it looks at, and nearer or farther by `factor`. */
function swing(ref: Scene, turn: number, tilt: number, factor: number) {
  const { C, viewer: { camera } } = ref;
  camera.cancelFlight();
  const at = focus(ref);
  const range = Math.min(Math.max(C.Cartesian3.distance(camera.positionWC, at) * factor, CLOSEST_3D * 2), 2e7);
  const pitch = Math.min(Math.max(camera.pitch + C.Math.toRadians(tilt), -Math.PI / 2 + 0.01), C.Math.toRadians(-10));
  camera.lookAt(at, new C.HeadingPitchRange(camera.heading + C.Math.toRadians(turn), pitch, range));
  camera.lookAtTransform(C.Matrix4.IDENTITY);
}
/** Flies down to a place's capital at a slant. */
async function visit({ C, viewer }: Scene, place: Country | null) {
  const found = place ? (await loadCapitals())[place.iso3] ?? place.label : SHOWPIECE;
  if (viewer.isDestroyed()) return;
  const range = place ? 28000 : 16000;
  const spot = new C.BoundingSphere(C.Cartesian3.fromDegrees(found[0], found[1], place ? 0 : 1500), 1);
  const slant = (r: number) => new C.HeadingPitchRange(0, C.Math.toRadians(-28), r);
  // Start close by: flying down from space would load the ground at every height on the way.
  viewer.camera.cancelFlight();
  viewer.scene.globe.preloadAncestors = false;
  viewer.camera.viewBoundingSphere(spot, slant(range * (calm() ? 1 : 1.8)));
  viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
  if (!calm()) viewer.camera.flyToBoundingSphere(spot, { offset: slant(range), duration: 2 });
}
function setRelief(ref: Scene, on: boolean) {
  const { C, viewer } = ref;
  const s = viewer.scene;
  s.globe.depthTestAgainstTerrain = on;
  s.fog.enabled = on;
  s.globe.preloadAncestors = true;
  if (ref.borders) ref.borders.show = !on; // too coarse to help this close
  s.screenSpaceCameraController.enableTilt = on;
  s.screenSpaceCameraController.minimumZoomDistance = on ? CLOSEST_3D : CLOSEST;
  if (on) s.skyAtmosphere ??= new C.SkyAtmosphere();
  if (s.skyAtmosphere) s.skyAtmosphere.show = on;
  viewer.terrainProvider = on ? ref.hills ??= terrain(C) : ref.flat;
}
/** From far away the regraded Earth pictures look best. Closer in, sharp tiles take over from them. */
function fadeDetail(ref: Scene, props: GlobeProps) {
  if (IS_STATIC) return;
  const { day, relief, states } = props;
  const { C, viewer, close } = ref;
  const { height } = viewer.camera.positionCartographic;
  const near = height < 2.5e6;
  if (near !== ref.near) { ref.near = near; paintMark(ref, props); }
  const alpha = relief ? 1 : Math.min(1, Math.max(0, (9e6 - height) / 4e6));
  if (alpha > 0 && !close.ground) {
    close.ground = satellite(C);
    close.aerial = usAerial(C, states);
    close.lights = cityLights(C);
    // Just above the Earth pictures, below map colors and borders.
    [close.lights, close.aerial, close.ground].forEach((layer) => viewer.imageryLayers.add(layer, 0));
    for (const k of ["night", "day"] as const) if (ref.earth[k]) viewer.imageryLayers.lowerToBottom(ref.earth[k]);
  }
  for (const k of ["ground", "aerial", "lights"] as const) {
    const layer = close[k];
    if (!layer) continue;
    layer.show = alpha > 0 && (k !== "lights" || !day);
    // Lights are 500 m a pixel, so they dim as the streets below come into view.
    layer.alpha = k === "lights" ? alpha * Math.min(1, Math.max(0.3, height / 1.2e6)) : alpha;
    if (k === "lights") continue;
    layer.brightness = day ? 1.15 : 0.7;
    layer.saturation = day ? 1.1 : 0.45;
  }
}

function showEarth(ref: Scene, { day, colorOf, onNotice }: GlobeProps) {
  const { C, viewer, earth, tileset } = ref;
  const want = day ? "day" : "night";
  if (!earth[want]) {
    const layer = C.ImageryLayer.fromProviderAsync(
      C.SingleTileImageryProvider.fromUrl(paths.earth(want)) as Promise<ImageryProvider>, {});
    layer.errorEvent.addEventListener(() => onNotice("The Earth picture did not load."));
    viewer.imageryLayers.add(layer, 0);
    earth[want] = layer;
  }
  // Google's tiles are a daylight photograph, so they stand in for the day view of plain Earth.
  const google = !!tileset && day && !colorOf;
  if (tileset) tileset.show = google;
  viewer.scene.globe.show = !google;
  for (const k of ["night", "day"] as const) if (earth[k]) earth[k].show = k === want;
  if (google && !ref.tileLines) {
    const instances = viewer.isDestroyed() ? [] : latestCountries.flatMap((c) => borderLines(c).map((line) => new C.GeometryInstance({
      geometry: new C.GroundPolylineGeometry({
        positions: C.Cartesian3.fromDegreesArray(line.flatMap(([x, y]) => [x, y])), width: 1.5, arcType: C.ArcType.RHUMB,
      }),
    })));
    ref.tileLines = viewer.scene.primitives.add(new C.GroundPolylinePrimitive({
      geometryInstances: instances,
      appearance: new C.PolylineMaterialAppearance({ material: C.Material.fromType("Color", { color: C.Color.fromCssColorString("rgba(235,248,252,0.7)") }) }),
      classificationType: C.ClassificationType.CESIUM_3D_TILE,
    })) as GroundPolylinePrimitive;
  }
  if (ref.tileLines) ref.tileLines.show = google;
}
let latestCountries: Country[] = [];

/** Puts a new layer in place and drops the old one once the new tiles have had time to draw. */
function swap(ref: Scene, key: "map" | "borders" | "mark", next: ImageryLayer | null, wait: number) {
  const { viewer } = ref;
  const old = ref[key];
  ref[key] = next;
  if (next) viewer.imageryLayers.add(next);
  // Order from the ground up: Earth, map colors, borders, selection.
  for (const k of ["map", "borders", "mark"] as const) if (ref[k]) viewer.imageryLayers.raiseToTop(ref[k]);
  if (old) setTimeout(() => { if (!viewer.isDestroyed()) viewer.imageryLayers.remove(old, true); }, next ? wait : 0);
}

function paintMap(ref: Scene, { colorOf, countries, states, showStates }: GlobeProps) {
  latestCountries = countries;
  const places = showStates ? [...countries, ...states] : countries;
  swap(ref, "map", colorOf && paintLayer(ref.C, places, (c) => { const fill = colorOf(c); return fill ? { fill } : null; }, 0.82), 350);
}
function paintBorders(ref: Scene, { countries, states, showStates, relief }: GlobeProps) {
  const places = showStates ? [...countries, ...states] : countries;
  swap(ref, "borders", paintLayer(ref.C, places, (c) => ({ stroke: c.kind === "state" ? "rgba(150,195,255,0.45)" : "rgba(140,180,240,0.32)", width: 0.9 })), 250);
  if (ref.borders) ref.borders.show = !relief;
}
function paintMark(ref: Scene, { selected, hovered, colorOf, relief }: GlobeProps) {
  if (relief) return swap(ref, "mark", null, 0); // a tint would hide the ground
  const places = [...new Set([selected, hovered].filter((c) => c !== null))];
  const next = places.length ? paintLayer(ref.C, places, (c) => c === selected
    ? { fill: colorOf || ref.near ? undefined : "rgba(62,126,246,0.42)", stroke: colorOf ? "#ffffff" : "#a9d3ff", width: 1.5, glow: "#3f90ff" }
    : { fill: colorOf ? "rgba(255,255,255,0.12)" : ref.near ? "rgba(90,150,255,0.1)" : "rgba(90,150,255,0.24)", stroke: "rgba(170,210,255,0.9)", width: 1.3 }) : null;
  swap(ref, "mark", next, 180);
}

type Spots = Record<string, [number, number]>;
let capitals: Spots | null = null;
let asking: Promise<Spots> | null = null;
const loadCapitals = () => asking ??= fetch(paths.capitals).then((r) => r.json() as Promise<Spots>).then((d) => (capitals = d), () => { asking = null; return {} as Spots; });
function placeOverlay({ C, viewer }: Scene, { selected, hovered, relief }: GlobeProps, halo: HTMLElement | null, pin: HTMLElement | null, star: HTMLElement | null) {
  const s = viewer.scene;
  const { camera } = viewer;
  const distance = C.Cartesian3.magnitude(camera.positionWC);
  const { clientWidth: w, clientHeight: h } = viewer.canvas;
  if (halo) {
    const center = s.cartesianToCanvasCoordinates(C.Cartesian3.ZERO);
    const fovy = (camera.frustum as { fovy?: number }).fovy ?? 1;
    const r = (Math.tan(Math.asin(Math.min(1, RADIUS / distance))) / Math.tan(fovy / 2)) * (h / 2);
    const fits = center && Number.isFinite(r) && r < Math.max(w, h) * 1.4;
    halo.style.opacity = fits && !relief ? String(Math.min(1, Math.max(0, 1.9 - r / (Math.min(w, h) * 0.62)))) : "0";
    if (fits) {
      halo.style.width = halo.style.height = `${r * 2}px`;
      halo.style.transform = `translate(${center.x - r}px, ${center.y - r}px)`;
    }
  }
  /** Where a spot is on screen, or null when it is round the back. */
  const onScreen = ([lon, lat]: [number, number]) => {
    const at = C.Cartesian3.fromDegrees(lon, lat, relief ? s.globe.getHeight(C.Cartographic.fromDegrees(lon, lat)) ?? 0 : 0);
    const up = C.Cartesian3.normalize(at, new C.Cartesian3());
    const away = C.Cartesian3.normalize(C.Cartesian3.subtract(camera.positionWC, at, new C.Cartesian3()), new C.Cartesian3());
    return C.Cartesian3.dot(up, away) > 0.08 ? s.cartesianToCanvasCoordinates(at) ?? null : null;
  };
  const place = relief ? null : hovered ?? selected;
  const p = place && onScreen(place.label);
  if (pin) {
    if (p) pin.style.transform = `translate(${p.x}px, ${p.y}px)`;
    pin.style.opacity = p ? "1" : "0";
  }
  if (star) {
    if (!capitals) void loadCapitals();
    const spot = selected?.capital ? capitals?.[selected.iso3] : undefined;
    const q = spot ? onScreen(spot) : null;
    star.style.opacity = q ? "1" : "0";
    if (q) star.style.transform = `translate(${q.x}px, ${q.y}px)`;
    // Keep the star's label clear of the pin when they are close.
    const [dx, dy] = q && p && place === selected ? [q.x - p.x, q.y - p.y] : [99, 99];
    pin?.classList.toggle("near", Math.hypot(dx, dy) < 20);
    star.classList.toggle("side", Math.abs(dx) < 70 && dy < 0 && dy > -75);
  }
}
