import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import { BRANDS } from "@/lib/cloud/brand";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Display serif for the Please Clarify headings. Not preloaded, so the Grill Them page never downloads it.
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap", preload: false });

const { metaTitle: title, description } = BRANDS["grill-them"];

export const metadata: Metadata = {
  metadataBase: new URL("https://grillthem.app"),
  title,
  description,
  applicationName: "Grill Them",
  alternates: { canonical: "/" },
  openGraph: { title, description, type: "website", siteName: "Grill Them", url: "https://grillthem.app", locale: "en_US" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#0b0a0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
