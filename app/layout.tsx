import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

const title = "Grill Them | Clarification as a service";
const description =
  "Clarification is the biggest bottleneck in agentic building. Grill Them sends the right questions to the right person, collects answers, and keeps your agent moving.";

export const metadata: Metadata = {
  metadataBase: new URL("https://grillthem.app"),
  title,
  description,
  openGraph: { title, description, type: "website", siteName: "Grill Them", url: "https://grillthem.app" },
  twitter: { card: "summary_large_image", title, description },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
