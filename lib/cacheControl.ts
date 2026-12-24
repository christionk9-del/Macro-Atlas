/**
 * How long Vercel's CDN and browsers keep an API reply. When a live source was down, the reply holds
 * saved figures, so it is kept only briefly and the live ones return soon after the source does.
 */
export function cacheFor(seconds: number, live: boolean) {
  return { "Cache-Control": live ? `public, max-age=3600, s-maxage=${seconds}` : "public, max-age=60, s-maxage=300" };
}
