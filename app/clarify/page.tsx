import { headers } from "next/headers";
import BrandLanding from "@/components/BrandLanding";
import { assignedSample } from "@/lib/clarify/assigned";
import { clarifyMetadataFor, clarifyViewport } from "./metadata";

export const viewport = clarifyViewport;

export async function generateMetadata() {
  return clarifyMetadataFor((await headers()).get("host"));
}

export default async function Clarify() {
  return <BrandLanding variant="please-clarify" sample={await assignedSample()} />;
}
