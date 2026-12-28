import { createHmac, timingSafeEqual } from "node:crypto";

// The one place that decides who gets Pro. Until there are accounts and billing, everyone is Free, except
// a browser whose owner typed PRO_PREVIEW_CODE at /pro-preview. Server only: never trust the page to say.
const CODE = process.env.PRO_PREVIEW_CODE;
export const COOKIE = "macro-atlas-pro";
export const DAYS = 30;
/** Off until the code is set, and long enough that guessing it is hopeless. */
export const previewIsOn = () => !!CODE && CODE.length >= 16;

const sign = (text: string) => createHmac("sha256", CODE!).update(text).digest("base64url");
const same = (a: string, b: string) => { const [x, y] = [sign(a), sign(b)].map((s) => Buffer.from(s)); return timingSafeEqual(x, y); };

export const codeIsRight = (given: string) => previewIsOn() && same(given, CODE!);
export function newPass(): string {
  const until = String(Date.now() + DAYS * 864e5);
  return `${until}.${sign(until)}`;
}
export function isPro(req: Request): boolean {
  if (!previewIsOn()) return false;
  const pass = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [until, mark] = pass?.split(".") ?? [];
  return !!until && !!mark && Number(until) > Date.now() && same(mark, sign(until));
}
/** Whether a request came from one of the site's own pages. */
export function fromHere(req: Request): boolean {
  const origin = req.headers.get("origin");
  return !!origin && URL.parse(origin)?.host === req.headers.get("host");
}
