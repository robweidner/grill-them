"use client";
import { useEffect, useId, useRef } from "react";
import { CloseIcon, PlusIcon } from "@/components/icons";

export type Opt = { id: number; value: string };

export const MAX_OPTIONS = 10; // the API accepts up to 10
export const MIN_ROWS = 2;
const MAX_LENGTH = 200; // per option, enforced by the API

// Ids only need to be unique in this tab. They are React keys, never rendered into the DOM.
let seq = 0;
export const newOpt = (value = ""): Opt => ({ id: ++seq, value });
export const blankOptions = (): Opt[] => [newOpt(), newOpt()];
export const optionsFrom = (values: string[]): Opt[] => {
  const rows = values.slice(0, MAX_OPTIONS).map((v) => newOpt(v));
  while (rows.length < MIN_ROWS) rows.push(newOpt());
  return rows;
};

// What gets sent: trimmed, non-empty, de-duplicated, capped.
export function toOptions(rows: Opt[]): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const v = r.value.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out.slice(0, MAX_OPTIONS);
}

const field =
  "min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none transition focus:border-ember/60 focus:bg-white/[0.07] disabled:opacity-50";

export default function OptionsBuilder({ value, onChange, disabled = false }: { value: Opt[]; onChange: (rows: Opt[]) => void; disabled?: boolean }) {
  const labelId = useId();
  const inputs = useRef(new Map<number, HTMLInputElement>());
  const focusNext = useRef<number | null>(null);

  // Runs after every render: the row we want to focus only exists once React has committed it.
  useEffect(() => {
    if (focusNext.current === null) return;
    inputs.current.get(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const filled = toOptions(value).length;
  const typed = value.filter((r) => r.value.trim()).length;
  const full = value.length >= MAX_OPTIONS;

  function setAt(id: number, text: string) {
    onChange(value.map((r) => (r.id === id ? { ...r, value: text } : r)));
  }

  function add() {
    if (full) return;
    const row = newOpt();
    focusNext.current = row.id;
    onChange([...value, row]);
  }

  function remove(id: number) {
    const i = value.findIndex((r) => r.id === id);
    if (i < 0) return;
    if (value.length <= MIN_ROWS) {
      // Keep two rows on screen: clear instead of removing.
      focusNext.current = id;
      setAt(id, "");
      return;
    }
    const next = value.filter((r) => r.id !== id);
    focusNext.current = next[Math.max(0, i - 1)].id;
    onChange(next);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>, row: Opt, i: number) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      // Enter moves through the list instead of sending the grill half-built.
      e.preventDefault();
      if (i < value.length - 1) inputs.current.get(value[i + 1].id)?.focus();
      else if (row.value.trim()) add();
    } else if (e.key === "Backspace" && !row.value && value.length > MIN_ROWS) {
      e.preventDefault();
      remove(row.id);
    }
  }

  // Pasting a list (one option per line) fills several rows at once.
  function onPaste(e: React.ClipboardEvent<HTMLInputElement>, row: Opt, i: number) {
    const lines = e.clipboardData.getData("text").split(/\r?\n/)
      .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim().slice(0, MAX_LENGTH))
      .filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    // A pasted list replaces this row and the empty rows right after it.
    let end = i + 1;
    while (end < value.length && !value[end].value.trim()) end++;
    const used = lines.slice(0, MAX_OPTIONS - (value.length - (end - i)));
    const rows = used.map((text, n) => (n === 0 ? { ...row, value: text } : newOpt(text)));
    focusNext.current = rows[rows.length - 1].id;
    onChange([...value.slice(0, i), ...rows, ...value.slice(end)]);
  }

  return (
    <div role="group" aria-labelledby={labelId} className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-2 text-xs text-white/50">
        <span id={labelId} className="font-medium uppercase tracking-wider">Answer options <span className="normal-case tracking-normal text-white/35">(optional)</span></span>
        <span className="tabular-nums text-white/35">{filled}/{MAX_OPTIONS}</span>
      </div>
      <ul className="space-y-2">
        {value.map((row, i) => {
          const letter = String.fromCharCode(65 + i);
          const canRemove = value.length > MIN_ROWS || !!row.value;
          return (
            <li key={row.id} className="pop-in flex items-center gap-2">
              <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-semibold transition ${row.value.trim() ? "bg-fire text-white" : "border border-white/10 bg-white/[0.04] text-white/40"}`}>{letter}</span>
              <input
                ref={(el) => { if (el) inputs.current.set(row.id, el); else inputs.current.delete(row.id); }}
                className={field}
                aria-label={`Option ${letter}`}
                placeholder={i === 0 ? "First option" : i === 1 ? "Second option" : "Another option"}
                value={row.value}
                maxLength={MAX_LENGTH}
                disabled={disabled}
                enterKeyHint={i < value.length - 1 ? "next" : "done"}
                onChange={(e) => setAt(row.id, e.target.value)}
                onKeyDown={(e) => onKeyDown(e, row, i)}
                onPaste={(e) => onPaste(e, row, i)}
              />
              <button
                type="button"
                onClick={() => remove(row.id)}
                disabled={disabled || !canRemove}
                aria-label={value.length > MIN_ROWS ? `Remove option ${letter}` : `Clear option ${letter}`}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/40 transition hover:bg-red-400/10 hover:text-red-300 disabled:pointer-events-none disabled:opacity-0"
              ><CloseIcon /></button>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={add}
          disabled={disabled || full}
          className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/20 px-3.5 py-2 text-xs font-medium text-white/70 transition hover:border-ember/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        ><PlusIcon className="h-3.5 w-3.5" />{full ? "10 options max" : "Add option"}</button>
        <p className="px-1 text-xs text-white/35" aria-live="polite">
          {typed > filled ? "Duplicate options are sent once."
            : filled === 1 ? "Add one more, or leave them empty for a free-text answer."
            : filled > 6 ? "Tip: 2 to 6 options are easiest to answer on a phone."
            : "2 to 6 work best. They can always write their own."}
        </p>
      </div>
    </div>
  );
}
