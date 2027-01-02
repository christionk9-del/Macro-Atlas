import { useSyncExternalStore } from "react";

// Starred measures, oldest first. Kept in this browser only.
const KEY = "macro-atlas:favorites";
const NONE: string[] = [];
const listeners = new Set<() => void>();
let list: string[] | null = null;

function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))].slice(0, 100) : NONE;
  } catch { return NONE; }
}
const tell = () => listeners.forEach((l) => l());
const fromOtherTab = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { list = null; tell(); } };
function subscribe(l: () => void) {
  if (!listeners.size) window.addEventListener("storage", fromOtherTab);
  listeners.add(l);
  return () => { listeners.delete(l); if (!listeners.size) { window.removeEventListener("storage", fromOtherTab); list = null; } };
}

/** The starred measures, and a switch for one of them. The switch says false when the browser can't keep the change. */
export function useFavorites(): [string[], (id: string) => boolean] {
  const favorites = useSyncExternalStore(subscribe, () => (list ??= read()), () => NONE);
  const toggle = (id: string) => {
    const now = list ?? read();
    list = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    let kept = true;
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { kept = false; }
    tell();
    return kept;
  };
  return [favorites, toggle];
}
