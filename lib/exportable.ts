import { METRICS } from "./metrics";

// What may be sold in a file. The rest stays on the free screen, because its owner limits paid use or
// has not said: BIS house prices, NYU Stern P/E ratios, UN crime figures, central bank rates (Switzerland's allows non-commercial use only), Realtor.com, and gold and
// silver, which have no official free source.
const NOT_FOR_SALE = new Set(["house-prices", "pe", "homicide", "policy-rate"]);
export const EXPORT_METRICS = METRICS.filter((m) => !NOT_FOR_SALE.has(m.id));
/** True where an image must always be the free, watermarked one. */
export const freeOnly = (metric: string | null | undefined) => !!metric && (NOT_FOR_SALE.has(metric) || metric.startsWith("house-"));

/** Currencies the European Central Bank sets a reference rate for, against the euro. */
export const ECB_CODES = ["AUD", "BRL", "CAD", "CHF", "CNY", "CZK", "DKK", "GBP", "HKD", "HUF", "IDR", "ILS", "INR", "ISK", "JPY", "KRW", "MXN", "MYR", "NOK", "NZD", "PHP", "PLN", "RON", "SEK", "SGD", "THB", "TRY", "USD", "ZAR"];
export const ECB_NOTICE = "Available free of charge from the European Central Bank. For information only, not for transactions.";
export const MARKET_FILES = [
  { id: "wti", label: "Oil, US (WTI)", unit: "US dollars per barrel" },
  { id: "brent", label: "Oil, Brent", unit: "US dollars per barrel" },
  { id: "gas", label: "Natural gas, US (Henry Hub)", unit: "US dollars per million Btu" },
  { id: "us10y", label: "US 10-year Treasury yield", unit: "percent" },
] as const;
