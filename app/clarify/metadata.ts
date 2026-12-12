import type { Metadata, Viewport } from "next";
import { BRANDS, CLARIFY_PALETTE, isClarifyHost } from "@/lib/cloud/brand";
import { CLARIFY_ORIGIN, GRILL_ORIGIN } from "@/lib/cloud/domains";

const { name, metaTitle: title, description } = BRANDS["please-clarify"];

// On a pleaseclarify.* host the page lives at https://pleaseclarify.com/. Everywhere else it is
// https://grillthem.app/clarify. The request host only picks one of these two fixed origins.
export function clarifyMetadataFor(host?: string | null): Metadata {
  const own = isClarifyHost(host);
  const url = own ? "/" : "/clarify";
  const images = [{ url: "/clarify/social-card", width: 1200, height: 630, alt: title }];
  return {
    metadataBase: new URL(own ? CLARIFY_ORIGIN : GRILL_ORIGIN),
    title, description, applicationName: name, alternates: { canonical: url },
    openGraph: { title, description, type: "website", siteName: name, url, locale: "en_US", images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const clarifyViewport: Viewport = { themeColor: CLARIFY_PALETTE.paper };
