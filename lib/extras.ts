import type { Country } from "./countries";

export interface Headline { title: string; url: string | null; source: string; at: string }
/** public/extras.js, a plain script that runs Markets, News and Alerts. */
export interface MacroExtras {
  mount: (el: HTMLElement | null, place: Country, part: string) => (() => void) | undefined;
  alerts: (place?: Country) => void;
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
