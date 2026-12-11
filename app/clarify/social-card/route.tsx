import { ImageResponse } from "next/og";
import { BRANDS, CLARIFY_PALETTE as C } from "@/lib/cloud/brand";

export function GET() {
  const brand = BRANDS["please-clarify"];
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "80px 96px", background: C.paper, color: C.ink, borderBottom: `14px solid ${C.sage}` }}>
    <div style={{ display: "flex", alignItems: "center", fontSize: 34, color: C.sage, fontWeight: 600 }}>
      <div style={{ width: 18, height: 18, borderRadius: 18, background: C.ochre, marginRight: 16 }} />
      {brand.name}
    </div>
    <div style={{ display: "flex", fontSize: 76, fontWeight: 600, lineHeight: 1.08, letterSpacing: -2, marginTop: 36 }}>{brand.hero}</div>
    <div style={{ display: "flex", fontSize: 30, color: C.walnut, marginTop: 36 }}>{brand.badge}</div>
  </div>, { width: 1200, height: 630 });
}
