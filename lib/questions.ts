import type { Country } from "./countries";
import { slugOf } from "./site";

/** One side of an era comparison: a place, and the year its line starts. */
export interface EraSide { place: Country; start: number }
export interface EraState { measure: string; span: number; sides: [EraSide, EraSide] }

export type Question = { id: string; ask: string; note: string } & (
  | { eras: { measure: string; span: number; sides: [[string, number], [string, number]] } }
  | { places: string[]; measure: string }
);

// The opening questions. Start years are picked so the turning points sit at the same distance from the left.
export const QUESTIONS: Question[] = [
  { id: "china-japan", ask: "Is China following Japan?", note: "House prices after inflation, with Japan’s 1990 peak lined up with China’s in 2020.",
    eras: { measure: "house-real", span: 32, sides: [["JPN", 1980], ["CHN", 2010]] } },
  { id: "us-2008", ask: "Is US housing repeating 2008?", note: "US house prices after inflation: the run-up to the 2008 crash, and the run since 2012.",
    eras: { measure: "house-real", span: 18, sides: [["USA", 1997], ["USA", 2012]] } },
  { id: "inflation", ask: "Is 1970s inflation back?", note: "US inflation in two eras. The 1970s came in waves, so 2022 is lined up with the first one, in 1974.",
    eras: { measure: "inflation", span: 20, sides: [["USA", 1965], ["USA", 2013]] } },
  { id: "texas-california", ask: "Texas or California?", note: "The two biggest US state economies, side by side.", places: ["US-TX", "US-CA"], measure: "gdp-per-capita" },
];
export const slugOfQuestion = (q: Question) => slugOf(q.ask);
