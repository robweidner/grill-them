"use client";
import { useState } from "react";

const URL_ = "https://grillthem.app";
const TEXT = "Your AI grills them, not you. One sharp question, one tap to answer. Try it in 5 seconds:";

// Native share sheet on phones; clipboard everywhere else.
export default function ShareButton({ className = "" }: { className?: string }) {
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Grill Them", text: TEXT, url: URL_ });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(URL_);
      setFailed(false); setDone(true); setTimeout(() => setDone(false), 1800);
    } catch { setFailed(true); }
  }

  if (failed) return <input aria-label="Select and copy the share link" readOnly value={URL_} onFocus={(event) => event.target.select()} className="w-44 rounded-lg bg-white/10 px-2 py-1 text-sm" />;

  return (
    <button
      type="button"
      onClick={share}
      className={`rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium transition hover:border-ember/50 hover:bg-white/10 ${className}`}
    >
      {done ? "Link copied" : "Share"}
    </button>
  );
}
