import type { Metadata } from "next";
import { headers } from "next/headers";
import { isClarifyHost } from "@/lib/cloud/brand";
import { clarifyMetadataFor } from "../clarify/metadata";

// On a pleaseclarify.* host the signed-in app takes the Please Clarify title and social card, never the
// Grill Them ones from the root layout. On every other host nothing changes.
export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("host");
  return isClarifyHost(host) ? clarifyMetadataFor(host) : {};
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
