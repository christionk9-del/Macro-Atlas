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
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
