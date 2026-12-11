import type { Metadata, Viewport } from "next";
import { BRANDS, CLARIFY_PALETTE, isClarifyHost } from "@/lib/cloud/brand";

const { name, metaTitle: title, description } = BRANDS["please-clarify"];

// On pleaseclarify.* the page is the site root, so its canonical URL, share URL and social card
// all stay on that domain. Everywhere else it lives at /clarify. The host comes from the request, so
// it is used only when it is a plain hostname on the Please Clarify domain.
export function clarifyMetadataFor(host?: string | null): Metadata {
  const own = !!host && /^[a-z0-9.-]+(:\d+)?$/i.test(host) && isClarifyHost(host);
  const base = own ? `https://${host}` : "https://grillthem.app";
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
