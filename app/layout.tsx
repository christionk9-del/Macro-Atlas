import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SITE } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Macro Atlas", template: "%s | Macro Atlas" },
  // Opens full screen from an iPhone's Home Screen, which its notifications need.
  appleWebApp: { capable: true, title: "Macro Atlas", statusBarStyle: "black" },
};
export const viewport: Viewport = { themeColor: "#050d13" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        {children}
        {/* Counts visits without cookies. The script exists only on Vercel. */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  );
}
