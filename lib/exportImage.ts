import type { Line } from "@/components/Chart";

// Draws an image twice over: on a canvas for PNG, or as SVG text. Both go through the same few strokes,
// so the two always match.
interface Say { size: number; color?: string; bold?: boolean; align?: "left" | "center" | "right"; alpha?: number }
interface Pen {
  box(x: number, y: number, w: number, h: number, fill: string, round?: number, edge?: string): void;
  path(d: string, how: { fill?: string; stroke?: string; width?: number; dash?: string; alpha?: number }): void;
  dot(x: number, y: number, r: number, fill: string, edge?: string): void;
  say(text: string, x: number, y: number, how: Say): void;
  picture(c: HTMLCanvasElement, x: number, y: number, w: number, h: number): void;
}
const FONT = `"Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif`;
const INK = "#eef3fb", MUTE = "#a6b3c8", LINE = "#2b3a55", BACK = "#070c18";

function canvasPen(ctx: CanvasRenderingContext2D): Pen {
  const p: Pen = {
    box(x, y, w, h, fill, round = 0, edge) {
      ctx.beginPath(); ctx.roundRect(x, y, w, h, round); ctx.fillStyle = fill; ctx.fill();
      if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke(); }
    },
    path(d, { fill, stroke, width = 1, dash, alpha = 1 }) {
      const shape = new Path2D(d);
      ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = ctx.lineCap = "round";
      if (fill) { ctx.fillStyle = fill; ctx.fill(shape); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash.split(" ").map(Number)); ctx.stroke(shape); }
      ctx.restore();
    },
    dot(x, y, r, fill, edge) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = r / 3; ctx.stroke(); } },
    say(text, x, y, { size, color = INK, bold, align = "left", alpha = 1 }) {
      ctx.save(); ctx.globalAlpha = alpha; ctx.font = `${bold ? 700 : 400} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(text, x, y); ctx.restore();
    },
    picture(c, x, y, w, h) { ctx.drawImage(c, x, y, w, h); },
  };
  return p;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (v: number) => String(Math.round(v * 100) / 100);
function svgPen(out: string[]): Pen {
  return {
    box(x, y, w, h, fill, round = 0, edge) { out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(round)}" fill="${fill}"${edge ? ` stroke="${edge}"` : ""}/>`); },
    path(d, { fill = "none", stroke, width = 1, dash, alpha = 1 }) { out.push(`<path d="${d}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${n(width)}" stroke-linejoin="round" stroke-linecap="round"` : ""}${dash ? ` stroke-dasharray="${dash}"` : ""} opacity="${alpha}"/>`); },
    dot(x, y, r, fill, edge) { out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${edge ? ` stroke="${edge}" stroke-width="${n(r / 3)}"` : ""}/>`); },
    say(text, x, y, { size, color = INK, bold, align = "left", alpha = 1 }) {
      out.push(`<text x="${n(x)}" y="${n(y)}" font-size="${n(size)}"${bold ? ` font-weight="700"` : ""} fill="${color}" text-anchor="${{ left: "start", center: "middle", right: "end" }[align]}" opacity="${alpha}">${esc(text)}</text>`);
    },
    picture(c, x, y, w, h) { out.push(`<image x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none" href="${c.toDataURL("image/jpeg", 0.92)}"/>`); },
  };
}

let ruler: CanvasRenderingContext2D | null = null;
function widthOf(text: string, size: number, bold = false) {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = `${bold ? 700 : 400} ${size}px ${FONT}`;
  return ruler.measureText(text).width;
}
/** Breaks text into lines. A little room is left, because an SVG may open in a wider font. */
function wrap(text: string, size: number, room: number, bold = false): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && widthOf(next, size, bold) > room * 0.95) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
}

export type FileKind = "png" | "svg";
export interface Legend {
  /** A color bar, low to high. */
  bar?: { colors: string[]; /** Between the colors. */ ticks?: string[]; /** Under each color. */ names?: string[] };
  /** Separate colors with a name each. */
  keys?: { color: string; label: string }[];
}
export interface Words {
  title: string;
  subtitle?: string;
  legend?: Legend;
  /** Who published the figures and for which years. Always drawn. */
  sources: string[];
  /** Map and picture credits. Their terms require them, so they are always drawn. */
  credits?: string[];
  /** Adds the Macro Atlas name. */
  branded: boolean;
}
type Draw = (pen: Pen) => void;

/** Everything under the picture: legend, sources and credits. Says how tall it is before drawing. */
function footer(words: Words, width: number, t: number): { height: number; draw: (pen: Pen, top: number) => void } {
  const pad = 20 * t, room = width - pad * 2, jobs: ((pen: Pen, top: number) => void)[] = [];
  let y = 14 * t;
  const { bar, keys } = words.legend ?? {};
  if (bar) {
    const at = y, w = Math.min(room, 520 * t), each = w / bar.colors.length;
    jobs.push((pen, top) => {
      bar.colors.forEach((c, i) => pen.box(pad + i * each, top + at, each - 1, 9 * t, c));
      bar.ticks?.forEach((s, i) => pen.say(s, pad + (i + 1) * each, top + at + 23 * t, { size: 11 * t, color: MUTE, align: "center" }));
      bar.names?.forEach((s, i) => { if (i % 2 === 0) pen.say(s, pad + (i + 0.5) * each, top + at + 23 * t, { size: 10.5 * t, color: MUTE, align: "center" }); });
    });
    y += 38 * t;
  }
  if (keys?.length) {
    let x = pad;
    for (const { color, label } of keys) {
      const w = widthOf(label, 12.5 * t) * 1.06 + 34 * t;
      if (x > pad && x + w > pad + room) { x = pad; y += 20 * t; }
      const [kx, ky] = [x, y];
      jobs.push((pen, top) => { pen.box(kx, top + ky, 11 * t, 11 * t, color, 2 * t, LINE); pen.say(label, kx + 17 * t, top + ky + 10 * t, { size: 12.5 * t }); });
      x += w;
    }
    y += 26 * t;
  }
  const lines = (text: string, size: number, color: string) => {
    for (const l of wrap(text, size, room)) { const at = y + size; jobs.push((pen, top) => pen.say(l, pad, top + at, { size, color })); y += size * 1.42; }
  };
  if (words.sources.length) lines(`Source: ${words.sources.join("; ")}`, 12.5 * t, INK);
  if (words.credits?.length) lines(`Map: ${words.credits.join("; ")}`, 10.5 * t, MUTE);
  lines(`${words.branded ? "Made with Macro Atlas, www.macromaps.tech, on " : "Made on "}${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}. For learning, not investment advice.`, 10.5 * t, MUTE);
  return { height: y + 12 * t, draw: (pen, top) => jobs.forEach((j) => j(pen, top)) };
}
function header(words: Words, width: number, t: number) {
  const pad = 20 * t, title = wrap(words.title, 22 * t, width - pad * 2, true), sub = words.subtitle ? wrap(words.subtitle, 13.5 * t, width - pad * 2) : [];
  return {
    height: 16 * t + title.length * 27 * t + sub.length * 19 * t + 10 * t,
    draw(pen: Pen) {
      title.forEach((l, i) => pen.say(l, pad, 38 * t + i * 27 * t, { size: 22 * t, bold: true }));
      sub.forEach((l, i) => pen.say(l, pad, 34 * t + title.length * 27 * t + i * 19 * t, { size: 13.5 * t, color: MUTE }));
    },
  };
}
const mark = (pen: Pen, right: number, bottom: number, t: number) => pen.say("MacroAtlas  ·  macromaps.tech", right - 18 * t, bottom - 16 * t, { size: 15 * t, bold: true, align: "right", alpha: 0.6 });

async function finish(kind: FileKind, w: number, h: number, k: number, name: string, draw: Draw): Promise<Blob> {
  if (kind === "svg") {
    const out: string[] = [];
    draw(svgPen(out));
    return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}" font-family='${FONT}' role="img"><title>${esc(name)}</title>${out.join("")}</svg>`], { type: "image/svg+xml" });
  }
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(w * k), height: Math.round(h * k) });
  const ctx = c.getContext("2d")!;
  ctx.scale(k, k);
  draw(canvasPen(ctx));
  const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
  c.width = c.height = 0; // phones are slow to give the memory back
  if (!blob) throw new Error("This device could not make the image. Close other tabs and try again.");
  return blob;
}

/** The globe as drawn just now, larger than the screen, with where its labels go in screen pixels. */
export interface Shot { canvas: HTMLCanvasElement; width: number; height: number; scale: number; pin: { x: number; y: number; label: string } | null; star: { x: number; y: number; label: string; side: boolean } | null; credits: string[]; /** False when some map detail had not arrived in time. */ sharp: boolean }
export async function globeImage(shot: Shot, words: Words, kind: FileKind): Promise<Blob> {
  await document.fonts.ready;
  const { width: w, height: h } = shot, t = Math.max(1, w / 1000);
  const all = { ...words, credits: [...(words.credits ?? []), ...shot.credits] };
  const head = header(all, w, t), foot = footer(all, w, t);
  const total = head.height + h + foot.height;
  return finish(kind, w, total, shot.scale, words.title, (pen) => {
    pen.box(0, 0, w, total, BACK);
    pen.picture(shot.canvas, 0, head.height, w, h);
    const { pin, star } = shot;
    if (star) {
      const [x, y] = [star.x, star.y + head.height], r = 7 * t;
      pen.path(`${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; return `${i ? "L" : "M"}${n(x + Math.cos(a) * q)} ${n(y + Math.sin(a) * q)}`; }).join("")}Z`, { fill: "#ffdf8f", stroke: "#5a430f", width: 0.6 * t });
      pen.say(star.label, star.side ? x + 11 * t : x, star.side ? y + 4 * t : y + 20 * t, { size: 11.5 * t, bold: true, align: star.side ? "left" : "center" });
    }
    if (pin) {
      const [x, y] = [pin.x, pin.y + head.height], wide = widthOf(pin.label, 13 * t, true) * 1.08 + 22 * t;
      pen.path(`M${n(x)} ${n(y)}V${n(y - 38 * t)}`, { stroke: "#ffffff", width: t, alpha: 0.7 });
      pen.dot(x, y, 5 * t, "#ffe2a6", "#e9bd62");
      pen.box(x - wide / 2, y - 66 * t, wide, 28 * t, "#0a101c", 7 * t, "#4b5f82");
      pen.say(pin.label, x, y - 47.5 * t, { size: 13 * t, bold: true, align: "center" });
    }
    if (words.branded) mark(pen, w, head.height + h, t);
    head.draw(pen);
    foot.draw(pen, head.height + h);
  });
}

/** Round numbers that cover a range, about five of them. */
function ticksFor(lo: number, hi: number): number[] {
  const rough = (hi - lo) / 5, size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough)!;
  const out: number[] = [];
  for (let i = Math.floor(lo / step + 1e-9); i <= Math.ceil(hi / step - 1e-9); i++) out.push(i * step);
  return out;
}
/** A chart redrawn large, with its scales. */
export async function chartImage(chart: { lines: Line[]; format: (v: number) => string; xLabel?: (x: number) => string }, words: Words, kind: FileKind): Promise<Blob> {
  await document.fonts.ready;
  const w = 1200, t = 1.35, { format, xLabel = String } = chart, lines = chart.lines.filter((l) => l.points.length);
  const all: Words = { ...words, legend: chart.lines.length > 1 ? { keys: chart.lines.map((l) => ({ color: l.color, label: l.points.length ? l.name : `${l.name}: No data` })) } : undefined };
  const head = header(all, w, t), foot = footer(all, w, t), h = 460, total = head.height + h + foot.height;
  const points = lines.flatMap((l) => l.points), xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  // From zero, like the chart on the page.
  const [lo, hi] = [Math.min(0, ...ys), Math.max(0, ...ys)], ticks = ticksFor(lo, hi === lo ? lo + 1 : hi);
  const left = 28 + Math.max(...ticks.map((v) => widthOf(format(v), 15))) * 1.08 + 12, right = w - 44, top = head.height + 16, bottom = head.height + h - 40;
  const px = (x: number) => (x1 === x0 ? (left + right) / 2 : left + ((x - x0) / (x1 - x0)) * (right - left));
  const py = (y: number) => bottom - ((y - ticks[0]) / (ticks.at(-1)! - ticks[0])) * (bottom - top);
  const step = Math.max(1, Math.ceil((x1 - x0) / 8));
  return finish(kind, w, total, 2, words.title, (pen) => {
    pen.box(0, 0, w, total, BACK);
    for (const v of ticks) {
      const zero = Math.abs(v) < 1e-12;
      pen.path(`M${n(left)} ${n(py(v))}H${n(right)}`, { stroke: zero ? "#5c7197" : LINE });
      pen.say(format(zero ? 0 : v), left - 12, py(v) + 5, { size: 15, color: MUTE, align: "right" });
    }
    for (let x = x1; x >= x0; x -= step) pen.say(xLabel(x), px(x), bottom + 27, { size: 15, color: MUTE, align: "center" });
    for (const l of lines) {
      const d = l.points.map(([x, y], i) => `${i ? "L" : "M"}${n(px(x))} ${n(py(y))}`).join("");
      if (lines.length === 1 && l.points.length > 1) pen.path(`${d}L${n(px(l.points.at(-1)![0]))} ${n(py(0))}L${n(px(l.points[0][0]))} ${n(py(0))}Z`, { fill: l.color, alpha: 0.14 });
      pen.path(d, { stroke: l.color, width: 3.5 });
      const [x, y] = l.points.at(-1)!;
      pen.dot(px(x), py(y), 6, l.color);
    }
    if (words.branded) mark(pen, right + 18, bottom, t);
    head.draw(pen);
    foot.draw(pen, head.height + h);
  });
}

export const fileName = (title: string, kind: FileKind) => `${title.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70)}.${kind}`;
/**
 * Hands over a file: through the share sheet on a phone, where it can go to Photos, or as a download.
 * False when the phone wants a fresh tap first, because making the image took too long.
 */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) {
      if ((e as Error).name === "AbortError") return true; // closed by the visitor
      if ((e as Error).name === "NotAllowedError") return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
/** "World Bank, 1990 to 2024" */
export const cite = (name: string, years: (number | string)[]) => {
  const s = [...years].sort();
  return s.length ? `${name}, ${s[0] === s.at(-1) ? s[0] : `${s[0]} to ${s.at(-1)}`}` : name;
};
