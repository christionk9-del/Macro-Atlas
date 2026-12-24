import type { NextConfig } from "next";

// Big files that change only with a release. Without this, browsers ask about each one on every visit.
const DAY = "public, max-age=86400, stale-while-revalidate=604800";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Google checks the referring site before it accepts the Maps key.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/:dir(cesium|flags|earth)/:path*", headers: [{ key: "Cache-Control", value: DAY }] },
    ];
  },
};
export default config;
