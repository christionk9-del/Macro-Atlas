"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { SaveChart, type Save } from "./SaveChart";

export interface Line { name: string; color: string; points: [number, number][] }

/** A small line chart. The first line gets a soft fill when it stands alone. */
export function Chart({ lines, format, height = 74, mark, onScrub, xLabel = String, save }: { lines: Line[]; format: (v: number) => string; height?: number; mark?: number; /** Offers the chart as an image, stamped with these words. */ save?: Save;
  /** Names a spot along the bottom, when it is not a year. */ xLabel?: (x: number) => string;
  /** Called with the year under the pointer, or null when it leaves. Without it the chart shows its own readout. */ onScrub?: (year: number | null) => void }) {
  const [picked, setPicked] = useState<number | null>(null);
  const id = useId();
  const all = lines.flatMap((l) => l.points);
  if (!all.length) return null;
  const w = 300;
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  // Totals read honestly from zero. Rates may dip below it.
  y0 = Math.min(0, y0);
  y1 = Math.max(0, y1);
  if (y0 === y1) y1 = y0 + 1;
  const px = (x: number) => (x1 === x0 ? w / 2 : ((x - x0) / (x1 - x0)) * w);
  const py = (y: number) => height - 4 - ((y - y0) / (y1 - y0)) * (height - 12);
  const path = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(y).toFixed(1)}`).join("");
  const dots = lines.flatMap((l) => {
    const at = picked ?? mark;
    const p = at == null ? l.points.at(-1) : l.points.find(([x]) => x === at) ?? l.points.at(-1);
    return p ? [{ c: l.color, x: px(p[0]), y: py(p[1]) }] : [];
  });
  const years = [...new Set(xs)].sort((a, b) => a - b);
  const pick = (year: number | null) => { if (year !== picked) { setPicked(year); onScrub?.(year); } };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = x0 + ((e.clientX - box.left) / box.width) * (x1 - x0);
    pick(years.reduce((best, y) => (Math.abs(y - x) < Math.abs(best - x) ? y : best), years[0]));
  };
  const step = (e: KeyboardEvent) => {
    const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    const i = picked == null ? years.length - 1 : years.indexOf(picked) + by;
    pick(years[Math.max(0, Math.min(years.length - 1, i))]);
  };
  const scrub = { tabIndex: 0, style: { touchAction: "pan-y", cursor: "crosshair", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" } as const,
    onPointerDown: drag, onPointerMove: drag, onPointerLeave: () => pick(null), onPointerCancel: () => pick(null), onKeyDown: step, onBlur: () => pick(null) };
  const middle = Math.round((x0 + x1) / 2);
  return (
    <figure>
      {!onScrub && (
        <p className="mb-1 min-h-[18px] text-xs text-mute tabular-nums">
          {picked == null ? "Drag across the chart to see each year" : (
            <span className="text-ink"><b>{picked}</b>{lines.map((l) => {
              const p = l.points.find(([x]) => x === picked);
              return (
                <span key={l.name} className="ml-2.5 inline-block whitespace-nowrap">
                  {lines.length > 1 && <i className="mr-1.5 inline-block size-2 rounded-full" style={{ background: l.color }} />}
                  {lines.length > 1 && `${l.name} `}{p ? format(p[1]) : "No data"}
                </span>
              );
            })}</span>
          )}
        </p>
      )}
      <div className="relative" {...scrub}>
        {picked != null && <span className="pointer-events-none absolute inset-y-0 w-px bg-white/50" style={{ left: `${(px(picked) / w) * 100}%` }} />}
        <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }} role="img"
          aria-label={lines.map((l) => `${l.name}: ${l.points.length ? `${format(l.points[0][1])} in ${xLabel(l.points[0][0])}, ${format(l.points.at(-1)![1])} in ${xLabel(l.points.at(-1)![0])}` : "no data"}`).join(". ")}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lines[0].color} stopOpacity="0.4" /><stop offset="1" stopColor={lines[0].color} stopOpacity="0.03" /></linearGradient></defs>
          {[0.33, 0.66].map((t) => <path key={t} d={`M0 ${height * t}H${w}`} stroke="#8caadc" strokeOpacity="0.2" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
          {y0 < 0 && <path d={`M0 ${py(0)}H${w}`} stroke="#8caadc" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />}
          {lines.length === 1 && lines[0].points.length > 1 && <path d={`${path(lines[0].points)}L${px(lines[0].points.at(-1)![0])} ${py(0)}L${px(lines[0].points[0][0])} ${py(0)}Z`} fill={`url(#${id})`} />}
          {lines.map((l) => <path key={l.name} d={path(l.points)} fill="none" stroke={l.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />)}
        </svg>
        {dots.map((d, i) => (
          <span key={i} className="absolute size-2 -translate-1/2 rounded-full ring-2 ring-white/25" style={{ left: `${(d.x / w) * 100}%`, top: d.y, background: d.c }} />
        ))}
      </div>
      <figcaption className="mt-1 flex justify-between text-xs text-mute tabular-nums">
        {x0 === x1 ? <span className="mx-auto">{xLabel(x0)}</span> : <><span>{xLabel(x0)}</span>{x1 - x0 > 3 && <span>{xLabel(middle)}</span>}<span>{xLabel(x1)}</span></>}
      </figcaption>
      {save && <SaveChart save={save} lines={lines} format={format} xLabel={xLabel} />}
    </figure>
  );
}
