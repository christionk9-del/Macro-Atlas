import { unstable_cache } from "next/cache";
import saved from "@/lib/data/government-debt.json";
import PLACES from "@/lib/data/places.json";
import { allLevels, central, joinDebt } from "@/lib/debtSums";
import type { Series } from "./types";

const COUNTRIES = PLACES.filter((p) => p.kind === "country").map((p) => p.iso3);
const live = unstable_cache(async (): Promise<Series> => {
  const [all, middle] = await Promise.all([allLevels(), central()]);
  const s = joinDebt(all, middle, saved.cia as unknown as Series["values"], COUNTRIES, null, new Date().toISOString().slice(0, 10));
  if (Object.keys(s.values).length < 100) throw new Error("Too few places have debt figures");
  return { ...s, copied: saved.series.saved };
}, ["government-debt-1"], { revalidate: 86400 });

export async function getDebt(): Promise<Series> {
  try { return await live(); } catch (err) {
    console.error("[World Bank] government-debt failed:", err instanceof Error ? err.message : err);
    return saved.series as unknown as Series;
  }
}
