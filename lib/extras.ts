import type { Country } from "./countries";

export interface Headline { title: string; url: string | null; source: string; at: string }
/** public/extras.js, a plain script that runs Markets, News and Alerts. */
export interface MacroExtras {
  mount: (el: HTMLElement | null, place: Country, part: string) => (() => void) | undefined;
  alerts: (place?: Country) => void;
  /** Switches every alert on or off, and says what happened. Call it straight from a tap: phones ask for permission then. */
  toggleAlerts: () => Promise<void>;
  /** Whether alerts are switched on. A "macro-alerts" event on window says when this or the list changes. */
  alerting: () => boolean;
  /** How many alerts are still waiting for their price. */
  watching: () => number;
  /** The country's US-listed stock fund and its currency, where it has them. */
  market: (iso3: string) => { fund: { ticker: string; symbol: string } | null; code: string | null; /** TradingView's name for the currency priced in dollars. */ pair?: string | null };
  /** False in the demo inside Claude, which blocks TradingView. */
  embeds: boolean;
  /** Draws a TradingView chart with several symbols, as percent change. */ chart: (el: HTMLElement, symbols: string[]) => void;
  /** Draws TradingView's own buy or sell rating of one symbol. */ rating: (el: HTMLElement, symbol: string) => void;
  /** Which market opens next, and which commodity. */ topic: (id: string, item?: string) => void;
  /** False where the page has no way to reach Webull, such as a normal website. */
  canLive: boolean;
  live: () => boolean;
  /** Live headlines through the viewer's own Webull connection. Rejects with a plain sentence. */
  headlines: () => Promise<Headline[]>;
}
declare global {
  interface Window { MacroExtras?: MacroExtras; MACRO_FILES?: Record<string, string> }
}
