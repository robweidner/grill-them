import { headers } from "next/headers";
import BrandLanding from "@/components/BrandLanding";
import { BRANDS } from "@/lib/cloud/brand";
import { clarifyMetadata } from "./clarify/metadata";

async function currentBrand() {
  return (await headers()).get("x-brand-variant") === "please-clarify" ? "please-clarify" : "grill-them";
}

export async function generateMetadata() {
  return await currentBrand() === "please-clarify" ? clarifyMetadata : { title: BRANDS["grill-them"].hero };
}

export default async function Home() {
  return <BrandLanding variant={await currentBrand()} />;
}
