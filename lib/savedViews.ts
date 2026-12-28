// Named views, kept in this browser only. They move to accounts once there are any.
export interface SavedView { name: string; url: string; at: string }
const KEY = "macro-atlas:views";
export const MAX_VIEWS = 30;
export function readViews(): SavedView[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((v): v is SavedView => typeof v?.name === "string" && typeof v.url === "string" && /^\/(\?|$)/.test(v.url)).slice(0, MAX_VIEWS) : [];
  } catch { return []; }
}
/** False when the browser blocks storage. */
export function keepViews(list: SavedView[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; }
}
