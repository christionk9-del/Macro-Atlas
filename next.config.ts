import type { NextConfig } from "next";

// Big files that change only with a release. Without this, browsers ask about each one on every visit.
const DAY = "public, max-age=86400, stale-while-revalidate=604800";

// Other names people type for a place. Each leads to its one page.
const ALIASES: Record<string, string> = {
  usa: "united-states", us: "united-states", america: "united-states", uk: "united-kingdom", "great-britain": "united-kingdom", britain: "united-kingdom",
  uae: "united-arab-emirates", turkiye: "turkey", "czech-republic": "czechia", "ivory-coast": "cote-d-ivoire", burma: "myanmar", holland: "netherlands",
  "cape-verde": "cabo-verde", swaziland: "eswatini", "east-timor": "timor-leste", drc: "democratic-republic-of-the-congo", "the-gambia": "gambia", "the-bahamas": "bahamas", "vatican-city": "vatican",
};

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      ...Object.entries(ALIASES).map(([from, to]) => ({ source: `/country/${from}`, destination: `/country/${to}`, permanent: true })),
      { source: "/country/antarctica", destination: "/countries", permanent: true }, // no longer on the map
      { source: "/country", destination: "/countries", permanent: true },
      { source: "/us/washington-dc", destination: "/us/district-of-columbia", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Other sites can't show this one inside a frame, where a hidden button could be clicked.
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          // Google checks the referring site before it accepts the Maps key.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/:dir(cesium|flags|earth)/:path*", headers: [{ key: "Cache-Control", value: DAY }] },
      { source: "/:file(extras\\.js|extras\\.css)", has: [{ type: "query", key: "v" }], headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Search engines should list the pages, not the raw figures behind them.
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    ];
  },
};
export default config;
