import type { Viewport } from "next";
import { headers } from "next/headers";
import BrandLanding from "@/components/BrandLanding";
import { assignedSample } from "@/lib/clarify/assigned";
import { isClarifyHost } from "@/lib/cloud/brand";
import { clarifyMetadataFor, clarifyViewport } from "./clarify/metadata";

async function currentBrand() {
  return (await headers()).get("x-brand-variant") === "please-clarify" ? "please-clarify" : "grill-them";
}

// The Grill Them title, description and social tags come from the root layout.
export async function generateMetadata() {
  return await currentBrand() === "please-clarify" ? clarifyMetadataFor((await headers()).get("host")) : {};
}

export async function generateViewport(): Promise<Viewport> {
  return await currentBrand() === "please-clarify" ? clarifyViewport : {};
}

export default async function Home() {
  const brand = await currentBrand();
  if (brand !== "please-clarify") return <BrandLanding variant={brand} />;
  return <BrandLanding variant={brand} sample={await assignedSample()} clarifyHost={isClarifyHost((await headers()).get("host"))} />;
}
