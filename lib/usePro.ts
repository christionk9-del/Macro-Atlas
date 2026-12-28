import { useEffect, useState } from "react";
import { IS_STATIC } from "./paths";

/** Whether this visitor has Pro, as the server sees it. The server checks again before it hands out any file. */
export function usePro(): boolean {
  const [pro, setPro] = useState(false);
  useEffect(() => { if (!IS_STATIC) fetch("/api/pro").then((r) => r.json()).then((r: { pro: boolean }) => setPro(r.pro), () => {}); }, []);
  return pro;
}
