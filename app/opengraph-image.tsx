import { ImageResponse } from "next/og";

export const alt = "Grill Them: Stop being the copy-paste bottleneck between two AIs.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center",
          padding: "72px 88px", background: "radial-gradient(circle at 50% -10%, #6b2a0c 0%, #0b0a0a 60%)", color: "#f5f1ee",
        }}
      >
        <div style={{ display: "flex", fontSize: 30, color: "#ffb347", letterSpacing: 4, textTransform: "uppercase" }}>
          Asynchronous agentic clarification
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 84, fontWeight: 800, lineHeight: 1.04, marginTop: 24 }}>
          <span>Stop being the copy-paste</span>
          <span style={{ color: "#ff6a1a" }}>bottleneck between two AIs.</span>
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "rgba(245,241,238,0.7)", marginTop: 36 }}>
          Your AI asks. Their AI drafts. Each of you approves in one tap.
        </div>
        <div style={{ display: "flex", fontSize: 30, fontWeight: 700, marginTop: 48 }}>grillthem.app · open core (MIT)</div>
      </div>
    ),
    size,
  );
}
