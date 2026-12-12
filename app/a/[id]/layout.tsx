import type { Metadata } from "next";
import { headers } from "next/headers";
import { isClarifyHost } from "@/lib/cloud/brand";
import { CLARIFY_ORIGIN } from "@/lib/cloud/domains";

const title = "A quick question for you";
const description = "Takes 5 seconds — no sign-in required.";

// Brand-neutral on purpose: this link goes to a friend, and its preview must never leak the question.
const metadata: Metadata = {
  title: { absolute: title },
  description,
  applicationName: null,
  robots: { index: false, follow: false },
  alternates: { canonical: null },
  openGraph: { title, description, type: "website", siteName: undefined, url: undefined },
  twitter: { card: "summary_large_image", title, description },
};

// On a pleaseclarify.* host the preview image URL names that domain. Nothing else changes.
export async function generateMetadata(): Promise<Metadata> {
  return isClarifyHost((await headers()).get("host")) ? { ...metadata, metadataBase: new URL(CLARIFY_ORIGIN) } : metadata;
}

export default function AnswerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
