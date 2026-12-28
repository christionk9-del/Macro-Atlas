"use client";

import { useState } from "react";
import { chartImage, fileName, saveFile, type FileKind } from "@/lib/exportImage";
import { IS_STATIC } from "@/lib/paths";
import { usePro } from "@/lib/usePro";
import type { Line } from "./Chart";

/** What a chart's image says about itself. */
export interface Save { title: string; subtitle?: string; sources: string[]; /** Always the free image, where the data's owner limits paid use. */ freeOnly?: boolean }

export function SaveChart({ save, ...chart }: { save: Save; lines: Line[]; format: (v: number) => string; xLabel?: (x: number) => string }) {
  const pro = usePro();
  const [say, setSay] = useState("");
  if (IS_STATIC) return null;
  const make = async (kind: FileKind) => {
    setSay("");
    try {
      const blob = await chartImage(chart, { ...save, branded: !pro || !!save.freeOnly }, kind);
      if (!await saveFile(blob, fileName(save.title, kind))) setSay("Tap again to save.");
    } catch (e) { setSay((e as Error).message || "The image could not be made."); }
  };
  return (
    <div className="mt-1 flex items-center justify-end gap-1 text-xs text-mute">
      <span role="status">{say || "Save chart"}</span>
      {(["png", "svg"] as const).map((k) => (
        <button key={k} type="button" onClick={() => void make(k)} aria-label={`Save chart as ${k.toUpperCase()}: ${save.title}`} className="min-h-9 min-w-11 rounded-md px-2 font-semibold hover:bg-white/10 hover:text-ink">{k.toUpperCase()}</button>
      ))}
    </div>
  );
}
