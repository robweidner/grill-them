"use client";
import { TONES, type Tone } from "@/lib/share";

export default function ToneToggle({ value, onChange, compact = false }: { value: Tone; onChange: (tone: Tone) => void; compact?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Message tone" className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-1">
      {TONES.map((t) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(t.id)}
            className={`rounded-full font-medium transition ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"} ${
              on ? "bg-fire text-white shadow-[0_6px_20px_-8px_rgba(255,77,31,0.9)]" : "text-white/55 hover:text-white"
            }`}
          >
            <span aria-hidden className="mr-1.5">{t.emoji}</span>{t.label}
          </button>
        );
      })}
    </div>
  );
}
