import file from "@/lib/data/series.json";
import corruption from "@/lib/data/corruption.json";
import homePrice from "@/lib/data/home-price.json";
import homicide from "@/lib/data/homicide.json";
import housePrices from "@/lib/data/house-prices.json";
import propertyCrime from "@/lib/data/property-crime.json";
import rent from "@/lib/data/rent.json";
import ruleOfLaw from "@/lib/data/rule-of-law.json";
import violentCrime from "@/lib/data/violent-crime.json";
import type { Metric } from "@/lib/metrics";
import type { EconomicsAdapter, Series } from "./types";
import { getDebt } from "./debt";
import { getPe } from "./markets";
import { getRates } from "./rates";
import { worldBank } from "./worldBank";

const SAVED = { ...file, homicide, "violent-crime": violentCrime, "property-crime": propertyCrime, "house-prices": housePrices, "home-price": homePrice, rent, corruption, "rule-of-law": ruleOfLaw } as unknown as Record<string, Series>;
// Order is preference. A licensed Statista adapter goes first once you have a key and its docs.
const economics: EconomicsAdapter[] = [worldBank];

export async function getSeries(metric: Metric): Promise<Series> {
  if (metric.id === "pe") return getPe();
  if (metric.id === "government-debt") return getDebt();
  if (metric.id === "policy-rate") return getRates();
  const saved = SAVED[metric.id];
  if (!metric.indicator) return saved;
  for (const adapter of economics) {
    if (!adapter.isEnabled()) continue;
    try {
      const live = await adapter.getSeries({ ...metric, indicator: metric.indicator });
      // US states come from the saved file. Places the live source lacks keep their saved figures.
      const ids = Object.keys(saved.values).filter((id) => !id.startsWith("US-") && !live.values[id]);
      return { ...live, copied: saved.saved, state: saved.state, filled: { ids, source: saved.country }, values: { ...saved.values, ...live.values } };
    } catch (err) {
      console.error(`[${adapter.name}] ${metric.id} failed:`, err);
    }
  }
  return saved;
}
