import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRANDS, CLARIFY_PALETTE as C } from "@/lib/cloud/brand";

// The Please Clarify social card. /clarify/social-card serves it, and so do /opengraph-image and
// /twitter-image on a pleaseclarify.* host. Each route renders it in place: no rewrite, no internal request.

// The card uses the page's serif display face (Newsreader). The image renderer takes only static
// ttf, otf or woff files, so assets/fonts/newsreader holds static copies with their license.
// The fonts load on first use, so a Grill Them image request never reads them.
const fontDir = join(process.cwd(), "assets/fonts/newsreader");
type Fonts = NonNullable<NonNullable<ConstructorParameters<typeof ImageResponse>[1]>["fonts"]>;
let fontsLoad: Promise<Fonts> | undefined;
function loadFonts(): Promise<Fonts> {
  fontsLoad ??= Promise.all([
    readFile(join(fontDir, "Newsreader-Medium-Display.ttf")),
    readFile(join(fontDir, "Newsreader-MediumItalic-Display.ttf")),
    readFile(join(fontDir, "Newsreader-Regular-Text.ttf")),
  ]).then(([medium, mediumItalic, regular]) => [
    { name: "Newsreader", data: medium, weight: 500 as const, style: "normal" as const },
    { name: "Newsreader", data: mediumItalic, weight: 500 as const, style: "italic" as const },
    { name: "Newsreader Text", data: regular, weight: 400 as const, style: "normal" as const },
  ]);
  return fontsLoad;
}

export const CLARIFY_CARD_SIZE = { width: 1200, height: 630 };

// The headline's first sentence breaks before these words, so each line reads as a phrase.
const BREAK_BEFORE = "your client";

export async function clarifyCard() {
  const fonts = await loadFonts();
  const brand = BRANDS["please-clarify"];
  const [lead, ...rest] = brand.hero.split(/(?<=\.)\s/);
  const accent = brand.heroAccent && lead.endsWith(brand.heroAccent) ? brand.heroAccent : "";
  const plainLead = accent ? lead.slice(0, -accent.length).trimEnd() : lead;
  const cut = plainLead.indexOf(` ${BREAK_BEFORE}`);
  const lines = cut > 0 ? [plainLead.slice(0, cut), plainLead.slice(cut + 1)] : [plainLead];
  const line = { display: "flex", fontSize: 84, lineHeight: 1.08, letterSpacing: -1.5 } as const;
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "72px 96px", background: C.paper, color: C.ink, fontFamily: "Newsreader", fontWeight: 500, borderBottom: `14px solid ${C.sage}` }}>
    <div style={{ display: "flex", alignItems: "center", fontFamily: "Newsreader Text", fontWeight: 400, fontSize: 40, color: C.sage }}>
      <div style={{ width: 18, height: 18, borderRadius: 18, background: C.ochre, marginRight: 16 }} />
      {brand.name}
    </div>
    <div style={{ display: "flex", flexDirection: "column", marginTop: 44 }}>
      {lines.map((text, i) => (
        <div key={i} style={line}>
          <span style={{ flexShrink: 0, whiteSpace: "nowrap" }}>{text}</span>
          {accent && i === lines.length - 1 && <span style={{ color: C.sage, fontStyle: "italic", flexShrink: 0, whiteSpace: "nowrap", marginLeft: 20 }}>{accent}</span>}
        </div>
      ))}
      {rest.length > 0 && <div style={line}>{rest.join(" ")}</div>}
    </div>
  </div>, { ...CLARIFY_CARD_SIZE, fonts });
}
