// Grill Them open core (MIT). Zero dependencies.
// QuestionSpec[] <-> the Codex CLI request_user_input tool: tabbed questions, at most 3 per call, each
// with a snake_case id, a short header and 2 to 3 mutually exclusive options. Codex adds a free-form
// "Other" entry to every question (isOther), so that entry is requested and never listed as an option.
import type { AnswersMap, QuestionSpec } from "../types";
import { chunk, clip, entryFrom, fitOptions, overflowHint, shownLabel, splitLabels } from "./shared";

export const CODEX_LIMITS = { questionsPerCall: 3, minOptions: 2, maxOptions: 3, headerChars: 12 } as const;
// Codex returns text typed into the notes field as "user_note: <text>".
const NOTE_PREFIX = /^user_note:\s*/i;
const MULTI_HINT = " Pick the closest one, or choose Other and list every one that fits.";

export type CodexOption = { label: string; description: string };
export type CodexQuestion = { id: string; header: string; question: string; isOther: true; options: CodexOption[] };
export type CodexRequestUserInput = { questions: CodexQuestion[] };
export type CodexCompiled = { tool: "request_user_input"; calls: CodexRequestUserInput[] };
export type CodexResponse = { answers: Record<string, { answers: string[] }> };

// QuestionSpec ids are free-form. Codex wants stable snake_case ids, unique within the grill.
export function codexIds(questions: QuestionSpec[]): string[] {
  const seen = new Set<string>();
  return questions.map((q, i) => {
    let id = q.id.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || `q${i + 1}`;
    if (/^[0-9]/.test(id)) id = `q_${id}`;
    while (seen.has(id)) id = `${id}_${i + 1}`;
    seen.add(id);
    return id;
  });
}

export function compileCodex(questions: QuestionSpec[]): CodexCompiled {
  const ids = codexIds(questions);
  const compiled: CodexQuestion[] = questions.map((q, i) => {
    const { shown, overflow, fillers } = fitOptions(q, CODEX_LIMITS.minOptions, CODEX_LIMITS.maxOptions);
    return {
      id: ids[i],
      header: clip(q.header, CODEX_LIMITS.headerChars),
      // Codex options are mutually exclusive, so a multi-select question collects extra picks as typed text.
      question: `${q.prompt}${overflowHint(overflow)}${q.multiSelect ? MULTI_HINT : ""}`,
      isOther: true,
      options: [
        ...shown.map((o) => ({ label: shownLabel(o), description: o.description || `Choose "${o.label}".` })),
        ...fillers,
      ],
    };
  });
  return { tool: "request_user_input", calls: chunk(compiled, CODEX_LIMITS.questionsPerCall).map((qs) => ({ questions: qs })) };
}

// Accepts the response of one call or of several merged calls.
export function parseCodexAnswer(questions: QuestionSpec[], response: CodexResponse | null | undefined): AnswersMap {
  const raw = response?.answers ?? {};
  const ids = codexIds(questions);
  const answers: AnswersMap = {};
  questions.forEach((q, i) => {
    const values = raw[ids[i]]?.answers ?? raw[q.id]?.answers;
    if (!Array.isArray(values)) return;
    const picks = values
      .filter((v): v is string => typeof v === "string")
      .flatMap((v) => {
        const typed = v.replace(NOTE_PREFIX, "");
        // Typed text on a multi-select question may name several options: "Red, Blue".
        return q.multiSelect ? splitLabels(q, typed) : [typed];
      });
    const entry = entryFrom(q, picks);
    if (entry) answers[q.id] = entry;
  });
  return answers;
}
