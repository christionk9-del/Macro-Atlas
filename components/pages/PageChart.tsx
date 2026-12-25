"use client";

import { signed } from "@/lib/eras";
import { formatValue, type Format } from "@/lib/metrics";
import { Chart, type Line } from "../Chart";

/** The app's chart for pages made on the server, which can name a format but not pass a function. */
export function PageChart({ lines, format, since = false, height = 180 }: { lines: Line[]; format: Format | "change"; /** Count the bottom axis from the start of each line. */ since?: boolean; height?: number }) {
  return (
    <>
      {lines.length > 1 && <ul className="mb-2 flex flex-wrap gap-x-4 text-[13px]">{lines.map((l) => <li key={l.name} className="flex items-center gap-1.5"><i className="size-2.5 rounded-full" style={{ background: l.color }} />{l.name}</li>)}</ul>}
      <Chart lines={lines} height={height} format={(v) => (format === "change" ? signed(v) : formatValue(v, format))}
        xLabel={since ? (x) => (x === 0 ? "Start" : `Year ${x}`) : undefined} />
    </>
  );
}
