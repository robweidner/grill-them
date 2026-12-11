// Edge Function copy of lib/core/schema.ts. Deploys upload only supabase/functions, so this cannot be imported
// from lib/. Keep everything below these two lines the same as that file (ai.ts differs in one import).
// SPDX-License-Identifier: MIT
export type QuestionOption = { label: string; description?: string; recommended?: boolean };
export type QuestionSpec = {
  id: string;
  header: string;
  prompt: string;
  multiSelect?: boolean;
  options: QuestionOption[];
  allowOther: boolean;
};
export type AnswerEntry = { selected: string[]; otherText?: string };
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid_object");
  return value as Record<string, unknown>;
}
export function field(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw Error("invalid_text");
  return value.trim();
}
function flag(value: unknown, fallback: boolean) {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") throw Error("invalid_flag");
  return value;
}
export function normalizeQuestionsInput(input: unknown): QuestionSpec[] {
  const body = Array.isArray(input) ? { questions: input } : record(input);
  const legacy = body.questions === undefined;
  const rows = legacy ? [{ prompt: body.question, options: body.options }] : body.questions;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 5) throw Error("invalid_questions");
  const ids = new Set<string>();
  return rows.map((value, index) => {
    const q = record(value);
    const id = field(q.id ?? "q" + (index + 1), 64);
    if (!/^[a-z0-9_-]+$/i.test(id) || id in Object.prototype || ids.has(id)) throw Error("invalid_id");
    ids.add(id);
    const opts = q.options ?? [];
    if (!Array.isArray(opts) || opts.length > 10) throw Error("invalid_options");
    const options = opts.map((value) => {
      const o = typeof value === "string" ? { label: value } : record(value);
      const label = field(o.label, legacy ? 200 : 120);
      return {
        label: label.slice(0, 120),
        ...(legacy && label.length > 120 ? { description: label } : {}),
        ...(o.description === undefined ? {} : { description: field(o.description, 200) }),
        ...(o.recommended === undefined ? {} : { recommended: flag(o.recommended, false) }),
      };
    });
    if (new Set(options.map((o) => o.label)).size !== options.length) throw Error("duplicate_option");
    return {
      id,
      header: field(q.header ?? "Question " + (index + 1), 16),
      prompt: field(q.prompt, 2000),
      multiSelect: flag(q.multiSelect, false),
      options,
      allowOther: flag(q.allowOther, true),
    };
  });
}
export function normalizeAnswers(questions: QuestionSpec[], input: unknown): Record<string, AnswerEntry> {
  const data = record(input);
  if (Object.keys(data).length !== questions.length) throw Error("invalid_answers");
  return Object.fromEntries(questions.map((q) => {
    const e = record(data[q.id]);
    const selected = e.selected;
    if (
      !Array.isArray(selected) || !selected.every((s) => q.options.some((o) => o.label === s)) ||
      new Set(selected).size !== selected.length
    ) throw Error("invalid_selection");
    const otherText = e.otherText === undefined || e.otherText === ""
      ? undefined
      : field(e.otherText, 4000);
    // Other text is always accepted, alone or as a note beside a selection. It does not count
    // toward the single-select limit, and allowOther only tells the client whether to offer it.
    if ((!selected.length && !otherText) || (!q.multiSelect && selected.length > 1)) {
      throw Error("invalid_selection");
    }
    return [q.id, { selected, ...(otherText ? { otherText } : {}) }];
  }));
}
export function formatAnswersSummary(questions: QuestionSpec[], answers: Record<string, AnswerEntry>) {
  return questions.map((q) =>
    q.header + ": " + [...answers[q.id].selected, answers[q.id].otherText].filter(Boolean).join(", ")
  ).join("\n");
}
export const slugifyBuddy = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// WEBHOOK_<SLUG> secrets belong to the operator. A recipient label alone must never route
// another signed-in account's grill (and its answer token) to the operator's bot.
export const ownsLegacyWebhooks = (userId: string, allowlist = "") =>
  allowlist.split(",").map((id) => id.trim().toLowerCase()).includes(userId.toLowerCase());
export function isSafeWebhookUrl(value: unknown): boolean {
  try {
    const u = new URL(field(value, 2048));
    return u.protocol === "https:" && !u.username && !u.password && !u.hash &&
      /^(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,63}$/i.test(u.hostname) &&
      !/\.(?:internal|local|localhost|lan|home|test|invalid|arpa)$/i.test(u.hostname);
  } catch {
    return false;
  }
}
