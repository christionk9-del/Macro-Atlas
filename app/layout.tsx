import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Macro Atlas",
  description: "Economics, markets, demographics and history for every country, on a 3D Earth.",
};
export const viewport: Viewport = { themeColor: "#050d13" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/extras.css" />
        {/* Markets, News and Alerts. It must be ready before the app starts, so it is not deferred. */}
        <script dangerouslySetInnerHTML={{ __html: 'window.MACRO_FILES={markets:"/data/markets.json",countries:"/data/countries.geojson",economy:"/api/economy"}' }} />
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/extras.js" />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
