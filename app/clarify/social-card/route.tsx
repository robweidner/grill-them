import { ImageResponse } from "next/og";
import { BRANDS } from "@/lib/cloud/brand";

export function GET() {
  const brand = BRANDS["please-clarify"];
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 90, background: brand.background, color: "white" }}>
    <span style={{ color: brand.accent, fontSize: 40 }}>{brand.name}</span>
    <p style={{ fontSize: 78 }}>{brand.hero}</p>
  </div>, { width: 1200, height: 630 });
}
