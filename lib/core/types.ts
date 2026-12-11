// Grill Them open core (MIT). Zero dependencies.
// The canonical question and answer contract shared by the answer page, the harness adapters and the API.

export type QuestionOption = {
  label: string;
  description?: string;
  recommended?: boolean;
};

export type QuestionSpec = {
  id: string;
  header: string;
  prompt: string;
  multiSelect?: boolean;
  options: QuestionOption[];
  // Advisory. Every surface keeps a "type your own" escape hatch so nobody is boxed in.
  // false only asks the surface to make that escape hatch less prominent.
  allowOther: boolean;
};

export type AnswerEntry = {
  // Option labels, exactly as they appear in QuestionSpec.options.
  selected: string[];
  otherText?: string;
};

export type AnswersMap = Record<string, AnswerEntry>;

// The id given to a legacy one-question grill that has no questions[] of its own.
export const LEGACY_QUESTION_ID = "q1";
// POST /api/answer accepts an answer string of 1 to 4000 characters.
export const ANSWER_SUMMARY_MAX = 4000;

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function cleanOptions(raw: unknown): QuestionOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: QuestionOption[] = [];
  for (const item of raw as unknown[]) {
    const o = (typeof item === "string" ? { label: item } : item) as Partial<QuestionOption> | null;
    if (!o || typeof o !== "object") continue;
    const label = text(o.label);
    // Labels identify an answer, so a repeated label cannot be told apart from the first one.
    if (!label || seen.has(label)) continue;
    seen.add(label);
    const description = text(o.description);
    out.push({ label, ...(description ? { description } : {}), ...(o.recommended === true ? { recommended: true } : {}) });
  }
  return out;
}

// One shape for both API generations: a multi-question grill returns its questions[], and a legacy
// grill (question + options) becomes a single free-form-friendly question. Malformed entries are dropped.
export function normalizeQuestions(info: {
  question?: string;
  options?: string[] | null;
  questions?: QuestionSpec[] | null;
}): QuestionSpec[] {
  const list: unknown[] = Array.isArray(info?.questions) ? info.questions : [];
  const out: QuestionSpec[] = [];
  const ids = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Partial<QuestionSpec>;
    const n = out.length + 1;
    const header = text(raw.header);
    const prompt = text(raw.prompt) || header;
    if (!prompt) continue;
    let id = text(raw.id) || `q${n}`;
    while (ids.has(id)) id = `${id}_${n}`;
    ids.add(id);
    out.push({
      id,
      header: header || `Question ${n}`,
      prompt,
      multiSelect: raw.multiSelect === true,
      options: cleanOptions(raw.options),
      allowOther: raw.allowOther !== false,
    });
  }
  if (out.length > 0) return out;

  const question = text(info?.question);
  if (!question) return [];
  return [{
    id: LEGACY_QUESTION_ID,
    header: "Question",
    prompt: question,
    multiSelect: false,
    options: cleanOptions(info?.options),
    allowOther: true,
  }];
}

export function hasAnswer(entry: AnswerEntry | null | undefined): entry is AnswerEntry {
  return !!entry && (entry.selected.length > 0 || !!entry.otherText?.trim());
}

// "Medium", "Red, Blue, teal" or "Medium — gift wrap it". Empty string when nothing was answered.
export function describeAnswer(question: QuestionSpec, entry: AnswerEntry | null | undefined): string {
  if (!hasAnswer(entry)) return "";
  const other = entry.otherText?.trim() ?? "";
  const picked = entry.selected.join(", ");
  if (!other) return picked;
  if (!picked) return other;
  // A multi-select reads as one list. A single pick plus typed text reads as a pick with a note.
  return question.multiSelect ? `${picked}, ${other}` : `${picked} — ${other}`;
}

// The plain-text `answer` sent next to the structured `answers` map. One question gives the bare answer.
// Several give one "Header: answer" line each.
export function summarizeAnswers(questions: QuestionSpec[], answers: AnswersMap, max = ANSWER_SUMMARY_MAX): string {
  const lines: string[] = [];
  for (const q of questions) {
    const line = describeAnswer(q, answers[q.id]);
    if (line) lines.push(questions.length > 1 ? `${q.header}: ${line}` : line);
  }
  const summary = lines.join("\n");
  return summary.length <= max ? summary : `${summary.slice(0, max - 1).trimEnd()}…`;
}
