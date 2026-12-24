// Writes public/earth/night.jpg and day.jpg from NASA imagery (public domain), using the
// copies shipped with the three-globe package. The night picture is regraded: deep blue sea,
// slate land and warm city lights.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const [W, H] = [4096, 2048];
mkdirSync("public/earth", { recursive: true });
const night = await sharp("assets/earth-night.jpg").removeAlpha().raw().toBuffer();
const day = await sharp("assets/earth-blue-marble.jpg").removeAlpha().raw().toBuffer();
const water = await sharp("assets/earth-water.png").resize(W, H, { kernel: "cubic" }).greyscale().raw().toBuffer();
const out = Buffer.alloc(W * H * 3);
const mix = (a, b, t) => a + (b - a) * t;
for (let i = 0; i < W * H; i++) {
  const [r, g, b] = [night[i * 3], night[i * 3 + 1], night[i * 3 + 2]];
  const light = Math.max(0, Math.min(1, (r * 0.6 + g * 0.4 - b * 0.55 - 9) / 62)); // cities are warm, land is blue
  const relief = (day[i * 3] * 0.35 + day[i * 3 + 1] * 0.45 + day[i * 3 + 2] * 0.2) / 255;
  const sea = water[i] / 255;
  const land = [22 + relief * 58, 30 + relief * 62, 44 + relief * 68];
  const ocean = [6 + relief * 10, 17 + relief * 22, 44 + relief * 44];
  for (let k = 0; k < 3; k++) {
    const base = mix(land[k], ocean[k], sea);
    out[i * 3 + k] = Math.min(255, mix(base, [255, 205, 130][k], Math.pow(light, 0.7) * (1 - sea * 0.7)));
  }
}
await sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 82 }).toFile("public/earth/night.jpg");
await sharp("assets/earth-blue-marble.jpg").jpeg({ quality: 80 }).toFile("public/earth/day.jpg");
console.log("earth pictures written");
