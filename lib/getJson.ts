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
