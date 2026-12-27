import type { IconName } from "@/components/icons";

/**
 * The agents a visitor can talk to. Shared by the hub and the server. To add one: an entry here, and its
 * instructions in ROLE_RULES in app/api/agents/route.ts.
 */
interface Role { id: string; label: string; icon: IconName; says: string; ask: readonly string[] }
export const ROLES = [
  { id: "guide", label: "Macro Atlas agent", icon: "globe", says: "Finds figures, compares and ranks places, and colors the map for you.", ask: ["Which countries have the lowest inflation?", "Compare Japan and Germany", "Show corruption on the map"] },
  { id: "trade", label: "Trade coach", icon: "trade", says: "Explains the trade you built: what it depends on and how it could go wrong.", ask: ["What am I betting on?", "What could make this trade lose?", "How different are these economies?"] },
  { id: "history", label: "Historian", icon: "history", says: "Connects the numbers to what happened.", ask: ["Why did Japan stop growing?", "What did inflation do to Argentina?", "How did South Korea get rich?"] },
] as const satisfies readonly Role[];
export type RoleId = (typeof ROLES)[number]["id"];

export const MAX_QUESTION = 600;
/** How many earlier messages go along with a question. */
export const MAX_HISTORY = 8;
export interface Said { role: "user" | "assistant"; text: string }
/** Something the assistant shows on the globe. */
export interface Show { map?: string; area?: "country" | "state"; place?: string }
/** One line of the reply stream. */
export type Event = { text: string } | { show: Show } | { looking: string } | { error: string } | { done: true };
