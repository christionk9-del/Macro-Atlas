// The built-in assistants. Shared by the Ask panel and the server.
export const ROLES = [
  { id: "guide", label: "Data guide", says: "Finds figures, ranks places and colors the map.", ask: ["Which countries have the lowest inflation?", "Compare Japan and Germany", "Show corruption on the map"] },
  { id: "trade", label: "Trade coach", says: "Explains the trade you built: what it depends on and how it could go wrong.", ask: ["What am I betting on?", "What could make this trade lose?", "How different are these economies?"] },
  { id: "history", label: "Historian", says: "Connects the numbers to what happened.", ask: ["Why did Japan stop growing?", "What did inflation do to Argentina?", "How did South Korea get rich?"] },
] as const;
export type RoleId = (typeof ROLES)[number]["id"];

export const MAX_QUESTION = 600;
/** How many earlier messages go along with a question. */
export const MAX_HISTORY = 8;
export interface Said { role: "user" | "assistant"; text: string }
/** Something the assistant shows on the globe. */
export interface Show { map?: string; area?: "country" | "state"; place?: string }
/** One line of the reply stream. */
export type Event = { text: string } | { show: Show } | { looking: string } | { error: string } | { done: true };
