import { useSyncExternalStore } from "react";

const listen = (tell: () => void) => { addEventListener("macro-alerts", tell); return () => removeEventListener("macro-alerts", tell); };
/** Whether alerts are switched on, and how many are waiting. The alerts themselves live in public/extras.js. */
export const useAlerts = () => ({
  on: useSyncExternalStore(listen, () => window.MacroExtras?.alerting() ?? false, () => false),
  watching: useSyncExternalStore(listen, () => window.MacroExtras?.watching() ?? 0, () => 0),
});
