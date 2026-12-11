import { ImageResponse } from "next/og";
import { BRANDS, CLARIFY_PALETTE as C } from "@/lib/cloud/brand";

// Line 1 is the headline's first sentence with its green accent. Line 2 is the second sentence.
export function GET() {
  const brand = BRANDS["please-clarify"];
  const [lead, ...rest] = brand.hero.split(/(?<=\.)\s/);
  const accent = brand.heroAccent && lead.endsWith(brand.heroAccent) ? brand.heroAccent : "";
  const plainLead = accent ? lead.slice(0, -accent.length).trimEnd() : lead;
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "80px 96px", background: C.paper, color: C.ink, borderBottom: `14px solid ${C.sage}` }}>
    <div style={{ display: "flex", alignItems: "center", fontSize: 34, color: C.sage, fontWeight: 600 }}>
      <div style={{ width: 18, height: 18, borderRadius: 18, background: C.ochre, marginRight: 16 }} />
      {brand.name}
    </div>
    {/* One box per word, so the line wraps between words and the accent words stay together. */}
    <div style={{ display: "flex", flexWrap: "wrap", fontSize: 72, fontWeight: 600, lineHeight: 1.1, letterSpacing: -2, marginTop: 40 }}>
      {plainLead.split(" ").map((word, i) => <span key={i} style={{ marginRight: 20 }}>{word}</span>)}
      {accent && <span style={{ color: C.sage, fontStyle: "italic" }}>{accent}</span>}
    </div>
    {rest.length > 0 && <div style={{ display: "flex", fontSize: 72, fontWeight: 600, lineHeight: 1.1, letterSpacing: -2, marginTop: 8 }}>{rest.join(" ")}</div>}
  </div>, { width: 1200, height: 630 });
}
