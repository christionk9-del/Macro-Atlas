import { formatValue } from "./metrics";

// Two eras lined up by their start. Shared by the Compare drawer and the written question pages.
export type Points = [number, number][];
export interface Side { place: { name: string }; start: number }
export interface Housing { countries: Record<string, { real?: Points; nominal?: Points; at?: string }>; states: Record<string, { index: Points; at: string }> }

export const ERA_COLORS = ["#e9bd62", "#6aaeff"];
// Sizes and price levels are shown as change since the start. Rates are shown as they are.
export const LEVELS = new Set(["house-real", "house-nominal", "gdp", "gdp-per-capita", "population"]);
export const signed = (v: number) => `${v > 0 ? "+" : ""}${formatValue(v, "percent")}`;
export const years = (n: number) => `${n} year${n === 1 ? "" : "s"}`;

export interface EraLine { label: string; side: Side; points: Points; missing: string | null }

/** One side's figures, with the bottom axis counted in years since its start. */
export function lineOf(side: Side, all: Points | undefined, level: boolean, span: number, label: string, realState: boolean): EraLine {
  const line: EraLine = { label, side, points: [], missing: null };
  if (!all?.length) return { ...line, missing: `No data for ${side.place.name}.${realState ? " State house prices are only available before inflation." : ""}` };
  const first = all.find(([y]) => y === side.start);
  if (level && !first) return { ...line, missing: `No figure for ${side.place.name} in ${side.start}. Its data runs from ${all[0][0]} to ${all.at(-1)![0]}.` };
  line.points = all.filter(([y]) => y >= side.start && y <= side.start + span).map(([y, v]) => [y - side.start, level ? (v / first![1] - 1) * 100 : v]);
  return line.points.length ? line : { ...line, missing: `No figures for ${side.place.name} from ${side.start}.` };
}

/** Plain sentences worked out from the two lines: the peak, and what came after it at the same distance. */
export function readings(lines: EraLine[], level: boolean, format: (v: number) => string): string[] {
  const facts = lines.filter((l) => l.points.length > 1).map((l) => {
    const peak = l.points.reduce((a, b) => (b[1] > a[1] ? b : a));
    const last = l.points.at(-1)!;
    const fell = level ? 1 - (100 + last[1]) / (100 + peak[1]) > 0.02 : last[1] < peak[1];
    return { l, peak, last, turned: peak[0] > l.points[0][0] && peak[0] < last[0] && fell };
  });
  const after = facts.length === 2 && facts.every((f) => f.turned) ? Math.min(...facts.map((f) => f.last[0] - f.peak[0])) : null;
  return facts.map(({ l, peak, last, turned }) => {
    const year = (x: number) => l.side.start + x;
    const place = l.side.place.name;
    const who = `${place} from ${l.side.start}`;
    if (!turned) return level ? `${who}: ${format(last[1])} by ${year(last[0])}.` : `${who}: ${format(l.points[0][1])} at the start, ${format(last[1])} by ${year(last[0])}.`;
    const later = (after != null && l.points.find(([x]) => x === peak[0] + after)) || last;
    const n = later[0] - peak[0];
    return level
      ? `${who}: peaked in ${year(peak[0])}, after ${years(peak[0])}. ${years(n)} later it was ${formatValue((1 - (100 + later[1]) / (100 + peak[1])) * 100, "percent")} lower.`
      : `${who}: peaked at ${format(peak[1])} in ${year(peak[0])}. ${years(n)} later it was ${format(later[1])}.`;
  });
}
