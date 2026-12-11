import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

const title = "Grill Them: your AI grills them, not you";
const description =
  "Stop texting “what do you want?” Your AI asks one sharp question, they answer in one tap, and your agent keeps going. Try it in 5 seconds.";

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
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
