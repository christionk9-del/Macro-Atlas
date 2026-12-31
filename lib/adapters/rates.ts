import { unstable_cache } from "next/cache";
import saved from "@/lib/data/policy-rate.json";
import { readRates } from "@/lib/bankRates";
import type { Series } from "./types";

const copy = saved as unknown as Series;
/** Asks each bank for this year and last, and adds that to the saved history. */
const live = unstable_cache(() => readRates(`${new Date().getFullYear() - 1}-01-01`, copy, null), ["policy-rate-1"], { revalidate: 6 * 3600 });

export async function getRates(): Promise<Series> {
  try { return await live(); } catch (err) {
    console.error("[rates] failed:", err instanceof Error ? err.message : err);
    return copy;
  }
}
