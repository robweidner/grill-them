import type { Metadata } from "next";
import { headers } from "next/headers";
import ClarifySample from "@/components/clarify/ClarifySample";
import { assignedSample } from "@/lib/clarify/assigned";
import { clarifyMetadataFor, clarifyViewport } from "../metadata";

export const viewport = clarifyViewport;

// Please Clarify title and social card on every host, never the Grill Them ones from the root layout.
export async function generateMetadata(): Promise<Metadata> {
  return {
    ...clarifyMetadataFor((await headers()).get("host")),
    title: { absolute: "A sample question | Please Clarify" },
    robots: { index: false, follow: true },
  };
}

export default async function Sample() {
  return <ClarifySample assigned={await assignedSample()} />;
}
