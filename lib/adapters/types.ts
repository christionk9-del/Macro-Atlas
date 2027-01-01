export interface SourceLink { name: string; url: string }

/** One measure for every place and year. */
export interface Series {
  metricId: string;
  /** The day a saved copy was made, or null when the figures were just fetched. */
  saved: string | null;
  /** The day live figures were fetched. */
  fetched?: string;
  /** The day of the saved copy that states and `filled` places come from. */
  copied?: string | null;
  country: SourceLink;
  /** Present when the measure also covers US states. */
  state?: SourceLink;
  /** Places the live source lacks, which keep figures from the saved file and its source. */
  filled?: { ids: string[]; source: SourceLink };
  /** The timeline's last year stands for the newest figures, even when they are from a later year. */
  latest?: boolean;
  /** Sources of single places, where they differ. */
  by?: Record<string, SourceLink>;
  /** The day of each place's newest figure, where it is known. */
  dates?: Record<string, string>;
  /** Year and value, oldest first, keyed by place id. */
  values: Record<string, [number, number][]>;
}

export interface EconomicsAdapter {
  name: string;
  isEnabled(): boolean;
  getSeries(metric: { id: string; indicator: string; about?: string }): Promise<Series>;
}

/** One line in the Economics drop-down. */
export interface Fact { l: string; t: string; y: number | null; s: "cia" | "calculated" | "bea" | "census" | "bls" | "iso" }
export type EconomyFacts = Record<"overview" | "prices" | "labor" | "trade" | "government", Fact[]>;
