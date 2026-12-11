"use client";

// A small radio group drawn as one pill. Arrow keys move the choice, like native radios.
export default function Segmented<T extends string>({ label, value, options, onChange, disabled = false, size = "sm" }: {
  label: string;
  value: T;
  options: { id: T; label: string; hint?: string }[];
  onChange: (next: T) => void;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const i = options.findIndex((o) => o.id === value);
    const next = options[(i + step + options.length) % options.length];
    onChange(next.id);
    // Focus follows the selection, so the next arrow press continues from the new choice.
    const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons[options.indexOf(next)]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="inline-flex max-w-full flex-wrap rounded-full border border-white/10 bg-white/[0.04] p-1">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={o.hint}
            disabled={disabled}
            onClick={() => onChange(o.id)}
            className={`rounded-full font-medium transition disabled:opacity-50 ${size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs"} ${
              on ? "bg-amber-300 text-black shadow-[0_6px_20px_-10px_rgba(251,191,36,0.9)]" : "text-white/55 hover:text-white"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
