"use client";
import { useEffect, useState } from "react";

// Polls the public counter every 5s. Errors are ignored: the badge just stays hidden until the API answers.
// The count is every answer so far, not one evening's. "light" is for the Please Clarify paper canvas.
export default function AnsweredCounter({ theme = "dark", label = "answered so far" }: { theme?: "dark" | "light"; label?: string }) {
  const light = theme === "light";
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    async function tick() {
      try {
        const r = await fetch("/api/status?count=1", { cache: "no-store" });
        if (!r.ok) return;
        const j = await r.json();
        if (alive && typeof j.answered_count === "number") setCount(j.answered_count);
      } catch { /* backend not deployed yet */ }
    }
    tick();
    const t = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  if (count === null) return null;
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${light ? "border-hairline bg-card text-walnut" : "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"}`}
      aria-live="polite"
    >
      <span className="relative flex h-2 w-2">
        <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:animate-none ${light ? "bg-sage/50" : "bg-emerald-400"}`} />
        <span className={`relative inline-flex h-2 w-2 rounded-full ${light ? "bg-sage" : "bg-emerald-400"}`} />
      </span>
      <span className={`tabular-nums ${light ? "font-semibold text-ink" : ""}`}>{count.toLocaleString()}</span> {label}
    </span>
  );
}
