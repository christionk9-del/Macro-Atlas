import PLACES from "@/lib/data/places.json";

// What a visitor writes down about something they hold. Everything here is their own entry, kept in
// their own browser. The form, the CSV import and the saved copy all pass through check() below.

export const KINDS = ["stock", "fund", "bond", "currency", "commodity", "cash", "other"] as const;
export type HoldingKind = (typeof KINDS)[number];
export const COMMODITIES = { wti: "Oil, US (WTI)", brent: "Oil, Brent", gas: "Natural gas", gold: "Gold", silver: "Silver" } as const;
export type Commodity = keyof typeof COMMODITIES;

export interface Holding {
  id: string;
  label: string;
  kind: HoldingKind;
  /** ISO 3166 alpha-3, from our place list. */
  country?: string;
  /** ISO 4217. */
  currency?: string;
  commodity?: Commodity;
  /** An amount always comes with its currency. */
  amount?: number;
  amountCurrency?: string;
  /** Percent, as the visitor wrote it. */
  weight?: number;
  /** The day the visitor entered it, as 2026-12-30. */
  asOf: string;
}

/** The fields as text, named like the columns of the CSV file. */
export const FIELDS = ["label", "kind", "country", "currency", "commodity", "amount", "amount_currency", "weight", "as_of"] as const;
export type Field = (typeof FIELDS)[number];
export type Draft = Record<Field, string>;
export type Problems = Partial<Record<Field, string>>;

export const MAX_LABEL = 60;
export const MAX_HOLDINGS = 500;

export const COUNTRIES = PLACES.filter((p) => p.kind === "country").map((p) => ({ id: p.iso3, name: p.name })).sort((a, b) => a.name.localeCompare(b.name));
const COUNTRY_NAMES = new Map(COUNTRIES.map((c) => [c.id, c.name]));
export const countryName = (id: string) => COUNTRY_NAMES.get(id) ?? id;

/** Currencies in use, from ISO 4217. Funds codes, metals and test codes are left out. */
export const CURRENCIES = ("AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK "
  + "DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT "
  + "LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF "
  + "SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG").split(" ");
const KNOWN_CURRENCIES = new Set(CURRENCIES);
let names: Intl.DisplayNames | undefined;
export const currencyName = (code: string) => (names ??= new Intl.DisplayNames("en", { type: "currency" })).of(code) ?? code;

const pad = (n: number) => String(n).padStart(2, "0");
/** A day on this device's calendar. */
export function dayFromNow(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const emptyDraft = (): Draft => ({ label: "", kind: "", country: "", currency: "", commodity: "", amount: "", amount_currency: "", weight: "", as_of: dayFromNow() });

/** A number as plain digits, never as 1e-7, so it reads back the same. */
export const digits = (n: number) => n.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 15 });

/** Plain digits only. "1,234" is 1234 to some people and 1.234 to others, so it is refused rather than guessed. */
function numberOf(text: string): number | string {
  if (!/^\d+(\.\d+)?$/.test(text)) return "Use digits only, such as 1234.50, without commas, signs or symbols.";
  if (text.replace(".", "").replace(/^0+/, "").length > 15) return "Use at most 15 digits.";
  const v = Number(text);
  return v > 0 ? v : "Must be more than 0. Leave it empty if you don’t want to say.";
}

/** Turns text into a holding, or says what is wrong with each field. Nothing missing is filled in. */
export function check(raw: Draft, id: string): { holding: Holding } | { problems: Problems } {
  const problems: Problems = {};
  const t = Object.fromEntries(FIELDS.map((f) => [f, raw[f].trim()])) as Draft;
  const kind = t.kind.toLowerCase(), country = t.country.toUpperCase(), currency = t.currency.toUpperCase(), commodity = t.commodity.toLowerCase(), paid = t.amount_currency.toUpperCase();
  if (!t.label) problems.label = "Enter a name.";
  else if (t.label.length > MAX_LABEL) problems.label = `Use at most ${MAX_LABEL} characters.`;
  if (!kind) problems.kind = "Choose a kind.";
  else if (!KINDS.includes(kind as HoldingKind)) problems.kind = `Unknown kind. Use ${KINDS.join(", ")}.`;
  if (country && !COUNTRY_NAMES.has(country)) problems.country = "Unknown country. Use a three-letter code, such as JPN.";
  if (currency && !KNOWN_CURRENCIES.has(currency)) problems.currency = "Unknown currency. Use a three-letter code, such as JPY.";
  if (commodity && !Object.hasOwn(COMMODITIES, commodity)) problems.commodity = `Unknown commodity. Use ${Object.keys(COMMODITIES).join(", ")}.`;
  const amount = t.amount ? numberOf(t.amount) : undefined, weight = t.weight ? numberOf(t.weight) : undefined;
  if (typeof amount === "string") problems.amount = amount;
  if (typeof weight === "string") problems.weight = weight;
  else if (weight && weight > 100) problems.weight = "A weight can’t be more than 100 percent.";
  if (paid && !KNOWN_CURRENCIES.has(paid)) problems.amount_currency = "Unknown currency. Use a three-letter code, such as USD.";
  else if (t.amount && !paid) problems.amount_currency = "Say which currency the amount is in.";
  else if (paid && !t.amount) problems.amount = "Enter an amount, or leave its currency empty.";
  const day = new Date(`${t.as_of}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(t.as_of) || Number.isNaN(+day) || day.toISOString().slice(0, 10) !== t.as_of || t.as_of < "1900") problems.as_of = "Use a date such as 2026-12-30.";
  // A day of slack, so an entry made before a flight west is still good after it.
  else if (t.as_of > dayFromNow(1)) problems.as_of = "This date is in the future.";
  if (Object.keys(problems).length) return { problems };
  return {
    holding: {
      id, label: t.label, kind: kind as HoldingKind, asOf: t.as_of,
      ...(country && { country }), ...(currency && { currency }), ...(commodity && { commodity: commodity as Commodity }),
      ...(typeof amount === "number" && { amount, amountCurrency: paid }), ...(typeof weight === "number" && { weight }),
    },
  };
}

export const draftOf = (h: Holding): Draft => ({
  label: h.label, kind: h.kind, country: h.country ?? "", currency: h.currency ?? "", commodity: h.commodity ?? "",
  amount: h.amount == null ? "" : digits(h.amount), amount_currency: h.amountCurrency ?? "", weight: h.weight == null ? "" : digits(h.weight), as_of: h.asOf,
});
