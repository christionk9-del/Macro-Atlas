import { useEffect, useState } from "react";
import type { Series } from "./adapters/types";
import { paths } from "./paths";
import { getJson } from "./useCountryData";

/** The figures for one measure. Undefined while loading, null if they did not load. */
export function useSeries(id: string | null): Series | null | undefined {
  const [state, setState] = useState<{ id: string; data: Series | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let stale = false;
    getJson(paths.series(id)).then(
      (data) => { if (!stale) setState({ id, data: data as Series }); },
      () => { if (!stale) setState({ id, data: null }); },
    );
    return () => { stale = true; };
  }, [id]);
  return state && state.id === id ? state.data : undefined;
}
