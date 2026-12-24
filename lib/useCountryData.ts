import { useCallback, useEffect, useState } from "react";

// One request per address, however many drop-downs need it.
const requests = new Map<string, Promise<unknown>>();
export function getJson(url: string): Promise<unknown> {
  let request = requests.get(url);
  if (!request) {
    request = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    request.catch(() => requests.delete(url));
    requests.set(url, request);
  }
  return request;
}

/** Loads one country's section. `load` must be a stable function, not one made during render. */
export function useCountryData<T>(iso3: string, load: (iso3: string) => Promise<T>) {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stale = false;
    load(iso3).then(
      (data) => { if (!stale) setState({ data, failed: false }); },
      () => { if (!stale) setState({ data: null, failed: true }); },
    );
    return () => { stale = true; };
  }, [iso3, attempt, load]);
  const retry = useCallback(() => { setState({ data: null, failed: false }); setAttempt((n) => n + 1); }, []);
  return { ...state, retry };
}
