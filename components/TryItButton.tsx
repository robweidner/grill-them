"use client";
import { trackBrandEvent, type BrandVariant } from "@/lib/cloud/brand";
import { useState } from "react";

// "light" is for the Please Clarify paper canvas. "dark" is the Grill Them default and must not change.
const BUTTON = {
  dark: "bg-fire text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] hover:brightness-110",
  light: "bg-sage text-card shadow-[0_10px_30px_-14px_rgba(43,91,76,0.7)] hover:bg-[#234a3e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage",
};

// Creates the fixed-copy demo grill and drops the visitor straight onto its answer page.
export default function TryItButton({ variant = "grill-them", theme = "dark", className = "", label = "Try it now (5 sec)" }: { variant?: BrandVariant; theme?: "dark" | "light"; className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function go() {
    trackBrandEvent(variant, "try_it_start");
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/grill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand_variant: variant, source: "try_it", asker: "Rob's AI", question: "demo" }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) {
        setErr("The demo has reached its hourly limit. Please try again later.");
        setBusy(false);
        return;
      }
      if (!r.ok || !j.answer_page_url) throw new Error(j.error || "unavailable");
      // Stay on the current origin (preview deploys, localhost) when the URL path is ours.
      const u = new URL(j.answer_page_url, window.location.origin);
      if (!/^\/a\/[a-zA-Z0-9-]+$/.test(u.pathname) || !u.searchParams.get("t")) throw new Error("Invalid answer link");
      window.location.assign(`${u.pathname}${u.search}`);
    } catch {
      setErr("The demo is warming up. Try again in a moment.");
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className={`${BUTTON[theme]} rounded-full px-6 py-3 text-base font-semibold transition disabled:opacity-60 ${className}`}
      >
        {busy ? "Opening your question…" : label}
      </button>
      {err && <span className={`text-xs ${theme === "light" ? "text-[#9b2c1d]" : "text-red-300"}`} role="alert">{err}</span>}
    </span>
  );
}
