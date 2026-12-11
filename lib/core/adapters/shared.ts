// Grill Them open core (MIT). Zero dependencies.
// Helpers every harness adapter shares: the "Other" escape hatch, label display, and mapping what a
// harness echoes back onto the canonical option labels.
import type { AnswerEntry, QuestionOption, QuestionSpec } from "../types";

export const OTHER_VALUE = "__other__";
export const OTHER_LABEL = "Other (type your own)";
export const RECOMMENDED_SUFFIX = " (Recommended)";
export const OTHER_TEXT_MAX = 400;

// Shorten to at most `max` UTF-16 units without cutting a surrogate pair in half.
export function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  let out = "";
  for (const ch of value) {
    if (out.length + ch.length > max - 1) break;
    out += ch;
  }
  return `${out.trimEnd()}…`;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// Recommended options first, otherwise the asker's order.
export function rankOptions(question: QuestionSpec): QuestionOption[] {
  return [...question.options.filter((o) => o.recommended), ...question.options.filter((o) => !o.recommended)];
}

export const shownLabel = (option: QuestionOption): string =>
  option.recommended ? `${option.label}${RECOMMENDED_SUFFIX}` : option.label;

// Harnesses with a hard option range (Claude Code 2 to 4, Codex 2 to 3) cannot show every option or
// a question with fewer than two. `shown` are real options, `overflow` moves into the question text,
// and `fillers` are stand-in choices that never count as an answer.
export type Filler = { label: string; description: string };
export const FILLERS: readonly Filler[] = [
  { label: "I'll type my answer", description: "Choose Other and write it in your own words." },
  { label: "Skip for now", description: "Leave this one unanswered." },
];

export function fitOptions(question: QuestionSpec, min: number, max: number) {
  const ranked = rankOptions(question);
  const shown = ranked.slice(0, max);
  const overflow = ranked.slice(max);
  const fillers = shown.length >= min ? [] : FILLERS.slice(0, min - shown.length);
  return { shown, overflow, fillers };
}

export function overflowHint(overflow: QuestionOption[]): string {
  if (overflow.length === 0) return "";
  return ` More choices: ${overflow.map((o) => o.label).join("; ")}. Choose Other to type one of these.`;
}

const fold = (s: string) => s.trim().toLowerCase();

// Canonical label for text a harness echoed back, with or without the "(Recommended)" suffix.
export function matchOption(question: QuestionSpec, raw: string): string | null {
  const want = fold(raw);
  if (!want) return null;
  const exact = question.options.find((o) => o.label === raw) ?? question.options.find((o) => shownLabel(o) === raw);
  if (exact) return exact.label;
  for (const o of question.options) {
    if (fold(o.label) === want || fold(`${o.label}${RECOMMENDED_SUFFIX}`) === want) return o.label;
  }
  return null;
}

const isFiller = (raw: string) => FILLERS.some((f) => fold(f.label) === fold(raw));
const isOtherMarker = (raw: string) => raw === OTHER_VALUE || fold(raw) === fold(OTHER_LABEL) || fold(raw) === "other";

// Build one AnswerEntry from the raw values a harness returned. Known labels become `selected`,
// anything else is the person's own words, and markers ("Other", filler choices) carry no content.
export function entryFrom(question: QuestionSpec, picks: string[], freeText = ""): AnswerEntry | null {
  const selected: string[] = [];
  const typed: string[] = [];
  for (const raw of picks) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    // Real options win, so an asker's own option that happens to be called "Other" still counts.
    const label = matchOption(question, raw);
    if (label) { if (!selected.includes(label)) selected.push(label); continue; }
    if (!isOtherMarker(raw) && !isFiller(raw)) typed.push(raw.trim());
  }
  if (freeText.trim()) typed.push(freeText.trim());
  // A single-select question has one pick. Extra picks from a careless harness become typed text.
  if (!question.multiSelect && selected.length > 1) typed.unshift(...selected.splice(1));
  if (selected.length === 0 && typed.length === 0) return null;
  return { selected, ...(typed.length > 0 ? { otherText: typed.join("; ") } : {}) };
}

// Split "Red, Blue, something else" into known labels and leftover text. Labels may contain commas,
// so this consumes the longest known label at each position instead of splitting on separators first.
export function splitLabels(question: QuestionSpec, raw: string): string[] {
  const known = question.options
    .flatMap((o) => [o.label, `${o.label}${RECOMMENDED_SUFFIX}`])
    .sort((a, b) => b.length - a.length);
  const labels: string[] = [];
  const typed: string[] = [];
  let rest = raw.trim();
  while (rest) {
    const lower = rest.toLowerCase();
    const hit = known.find((k) => lower.startsWith(k.toLowerCase()) && /^\s*([,;\n]|$)/.test(rest.slice(k.length)));
    const end = hit ? hit.length : rest.search(/[,;\n]|$/);
    const piece = rest.slice(0, end).trim();
    if (piece) (hit ? labels : typed).push(piece);
    rest = rest.slice(end).replace(/^\s*[,;\n]?\s*/, "");
  }
  // The person's own words stay together as one piece of text.
  return typed.length > 0 ? [...labels, typed.join(", ")] : labels;
}
