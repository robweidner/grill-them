"use client";
import { useEffect, useState } from "react";

// Polls the public counter every 5s. Errors are ignored: the badge just stays hidden until the API answers.
export default function AnsweredCounter() {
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
    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200" aria-live="polite">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      <span className="tabular-nums">{count.toLocaleString()}</span> answered tonight
    </span>
  );
}
