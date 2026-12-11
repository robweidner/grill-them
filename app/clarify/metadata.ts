import type { Metadata } from "next";
import { BRANDS } from "@/lib/cloud/brand";

const { name, hero, description } = BRANDS["please-clarify"];
const title = name + " | " + hero;
const url = "https://grillthem.app/clarify";
const images = ["/clarify/social-card"];
export const clarifyMetadata: Metadata = {
  title, description, applicationName: name, alternates: { canonical: url },
  openGraph: { title, description, siteName: name, url, images },
  twitter: { card: "summary_large_image", title, description, images },
};
