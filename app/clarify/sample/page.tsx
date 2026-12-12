import type { Metadata } from "next";
import { headers } from "next/headers";
import ClarifySample from "@/components/clarify/ClarifySample";
import { assignedSample } from "@/lib/clarify/assigned";
import { clarifyMetadataFor, clarifyViewport } from "../metadata";

export const viewport = clarifyViewport;

// Please Clarify title and social card on every host, never the Grill Them ones from the root layout.
export async function generateMetadata(): Promise<Metadata> {
  const base = clarifyMetadataFor((await headers()).get("host"));
  return {
    ...base,
    title: { absolute: "A sample question | Please Clarify" },
    alternates: { canonical: "/clarify/sample" },
    openGraph: { ...base.openGraph, url: "/clarify/sample" },
    robots: { index: false, follow: true },
  };
}

export default async function Sample() {
  return <ClarifySample assigned={await assignedSample()} />;
}
