"use client";
import { trackBrandEvent, type BrandVariant } from "@/lib/cloud/brand";
import { useState } from "react";

// Creates the fixed-copy demo grill and drops the visitor straight onto its answer page.
export default function TryItButton({ variant = "grill-them", className = "", label = "Try it now (5 sec)" }: { variant?: BrandVariant; className?: string; label?: string }) {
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
        className={`${variant === "please-clarify" ? "bg-emerald-200 !text-slate-950" : "bg-fire shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)]"} rounded-full px-6 py-3 text-base font-semibold text-white transition hover:brightness-110 disabled:opacity-60 ${className}`}
      >
        {busy ? "Opening your question…" : label}
      </button>
      {err && <span className="text-xs text-red-300" role="alert">{err}</span>}
    </span>
  );
}
