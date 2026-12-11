"use client";
import { useState } from "react";

// Creates the fixed-copy demo grill and drops the visitor straight onto its answer page.
export default function TryItButton({ className = "", label = "Try it now (5 sec)" }: { className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function go() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/grill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "try_it", asker: "Rob's AI", question: "demo" }),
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
        className={`bg-fire rounded-full px-6 py-3 text-base font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110 disabled:opacity-60 ${className}`}
      >
        {busy ? "Opening your grill…" : label}
      </button>
      {err && <span className="text-xs text-red-300" role="alert">{err}</span>}
    </span>
  );
}
