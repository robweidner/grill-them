import type { Metadata, Viewport } from "next";
import { BRANDS, CLARIFY_PALETTE, isClarifyHost } from "@/lib/cloud/brand";

const { name, metaTitle: title, description } = BRANDS["please-clarify"];

// Only a configured deployment domain may supply absolute metadata URLs.
export function clarifyMetadataFor(host?: string | null): Metadata {
  const domain = process.env.CLARIFY_CANONICAL_HOST?.toLowerCase();
  const own = !!domain && isClarifyHost(domain) && host?.toLowerCase() === domain;
  const base = own ? `https://${domain}` : "https://grillthem.app";
  const url = own ? "/" : "/clarify";
  const images = [{ url: "/clarify/social-card", width: 1200, height: 630, alt: title }];
  return {
    metadataBase: new URL(base),
    title, description, applicationName: name, alternates: { canonical: url },
    openGraph: { title, description, type: "website", siteName: name, url, locale: "en_US", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const clarifyMetadata = clarifyMetadataFor();
export const clarifyViewport: Viewport = { themeColor: CLARIFY_PALETTE.paper };
