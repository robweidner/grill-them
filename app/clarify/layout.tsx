import type { Metadata } from "next";
import { headers } from "next/headers";
import { isClarifyHost } from "@/lib/cloud/brand";
import { clarifyMetadataFor } from "./metadata";

// Pages under /clarify, such as /clarify/stats, take the Please Clarify title and social card on a
// pleaseclarify.* host. On other hosts they keep what they have today.
export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("host");
  return isClarifyHost(host) ? clarifyMetadataFor(host) : {};
}

export default function ClarifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
