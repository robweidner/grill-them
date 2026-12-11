// Grill Them open core (MIT). Zero dependencies.
// QuestionSpec[] <-> Claude Code's AskUserQuestion tool: 1 to 4 questions per call, each with a header
// of at most 12 characters and 2 to 4 options. Claude Code adds its own "Other" choice to every
// question, so the escape hatch is always there and must not be listed as an option.
import type { AnswersMap, QuestionSpec } from "../types";
import { chunk, clip, entryFrom, fitOptions, overflowHint, shownLabel, splitLabels } from "./shared";

export const CLAUDE_LIMITS = { questionsPerCall: 4, minOptions: 2, maxOptions: 4, headerChars: 12 } as const;

export type ClaudeOption = { label: string; description: string };
export type ClaudeQuestion = { question: string; header: string; multiSelect: boolean; options: ClaudeOption[] };
export type ClaudeAskUserQuestionInput = { questions: ClaudeQuestion[] };
export type ClaudeCodeCompiled = { tool: "AskUserQuestion"; calls: ClaudeAskUserQuestionInput[] };
// AskUserQuestion returns its answers keyed by the question text.
export type ClaudeAnswers = Record<string, string | string[]>;

// AskUserQuestion keys answers by question text, so each text must be unique across the whole grill.
function questionTexts(questions: QuestionSpec[]): string[] {
  const seen = new Set<string>();
  return questions.map((q, i) => {
    const { overflow } = fitOptions(q, CLAUDE_LIMITS.minOptions, CLAUDE_LIMITS.maxOptions);
    const base = `${q.prompt}${overflowHint(overflow)}`;
    let value = base;
    if (seen.has(value)) value = `${q.header}: ${base}`;
    if (seen.has(value)) value = `${base} (${i + 1})`;
    seen.add(value);
    return value;
  });
}

export function compileClaudeCode(questions: QuestionSpec[]): ClaudeCodeCompiled {
  const texts = questionTexts(questions);
  const compiled: ClaudeQuestion[] = questions.map((q, i) => {
    const { shown, fillers } = fitOptions(q, CLAUDE_LIMITS.minOptions, CLAUDE_LIMITS.maxOptions);
    return {
      question: texts[i],
      header: clip(q.header, CLAUDE_LIMITS.headerChars),
      multiSelect: q.multiSelect === true,
      options: [
        ...shown.map((o) => ({ label: shownLabel(o), description: o.description || `Choose "${o.label}".` })),
        ...fillers,
      ],
    };
  });
  return { tool: "AskUserQuestion", calls: chunk(compiled, CLAUDE_LIMITS.questionsPerCall).map((qs) => ({ questions: qs })) };
}

// Accepts the answers of one call or of several merged calls, either bare or wrapped as { answers }.
export function parseClaudeAnswer(questions: QuestionSpec[], result: ClaudeAnswers | { answers: ClaudeAnswers } | null | undefined): AnswersMap {
  const wrapped = (result as { answers?: unknown } | null)?.answers;
  const raw = (wrapped && typeof wrapped === "object" && !Array.isArray(wrapped) ? wrapped : result ?? {}) as ClaudeAnswers;
  const texts = questionTexts(questions);
  const answers: AnswersMap = {};
  questions.forEach((q, i) => {
    const value = raw[texts[i]] ?? raw[q.prompt];
    if (value == null) return;
    // A multi-select comes back as one "A, B" string. A single answer is kept whole so that typed
    // text with a comma in it stays in one piece.
    const picks = (Array.isArray(value) ? value : [value])
      .filter((v): v is string => typeof v === "string")
      .flatMap((v) => (q.multiSelect ? splitLabels(q, v) : [v]));
    const entry = entryFrom(q, picks);
    if (entry) answers[q.id] = entry;
  });
  return answers;
}
