// Grill Them open core (MIT). Zero dependencies.
// QuestionSpec[] <-> MCP form-mode elicitation (`elicitation/create`), using the SEP-1330 enum schemas
// from the 2025-11-25 specification: a flat object whose properties are primitives or enums.
import type { AnswersMap, QuestionSpec } from "../types";
import { OTHER_LABEL, OTHER_TEXT_MAX, OTHER_VALUE, entryFrom, rankOptions, shownLabel } from "./shared";

type Choice = { const: string; title: string };

export type McpSingleSelect = { type: "string"; title: string; description: string; oneOf: Choice[] };
export type McpMultiSelect = { type: "array"; title: string; description: string; minItems: number; items: { anyOf: Choice[] } };
export type McpText = { type: "string"; title: string; description: string; minLength?: number; maxLength: number };
export type McpField = McpSingleSelect | McpMultiSelect | McpText;

export type McpRequestedSchema = { type: "object"; properties: Record<string, McpField>; required: string[] };
// The `params` of an `elicitation/create` request.
export type McpElicitationParams = { mode: "form"; message: string; requestedSchema: McpRequestedSchema };
export type McpElicitationResult = { action: string; content?: Record<string, unknown> | null };

export type McpElicitationOptions = { message?: string; asker?: string; context?: string | null };

// Property name of the free-text field that goes with each question: "<id>_other", or a longer
// name when another question already uses that id.
export function mcpOtherFields(questions: QuestionSpec[]): Record<string, string> {
  const taken = new Set(questions.map((q) => q.id));
  const out: Record<string, string> = {};
  for (const q of questions) {
    let key = `${q.id}_other`;
    while (taken.has(key)) key = `${key}_text`;
    taken.add(key);
    out[q.id] = key;
  }
  return out;
}

// A real label may equal the reserved Other value. Encode just that choice.
function reservedLabelValue(question: QuestionSpec): string {
  let value = "__listed_other__";
  while (question.options.some((o) => o.label === value)) value += "_";
  return value;
}

function describe(question: QuestionSpec): string {
  const details = rankOptions(question)
    .filter((o) => o.description)
    .map((o) => `• ${o.label}: ${o.description}`);
  const pick = question.multiSelect ? "Pick every one that fits." : "Pick one.";
  return [question.prompt, ...details, `${pick} Choose "${OTHER_LABEL}" to write your own answer.`].join("\n");
}

export function compileMcpElicitation(questions: QuestionSpec[], options: McpElicitationOptions = {}): McpElicitationParams {
  const otherFields = mcpOtherFields(questions);
  const properties: Record<string, McpField> = {};
  const required: string[] = [];

  for (const q of questions) {
    required.push(q.id);
    if (q.options.length === 0) {
      properties[q.id] = { type: "string", title: q.header, description: q.prompt, minLength: 1, maxLength: OTHER_TEXT_MAX };
      continue;
    }
    // No `default` on purpose: a pre-selected recommendation turns "accept" into a rubber stamp.
    const choices: Choice[] = [
      ...rankOptions(q).map((o) => ({ const: o.label === OTHER_VALUE ? reservedLabelValue(q) : o.label, title: shownLabel(o) })),
      { const: OTHER_VALUE, title: OTHER_LABEL },
    ];
    properties[q.id] = q.multiSelect
      ? { type: "array", title: q.header, description: describe(q), minItems: 1, items: { anyOf: choices } }
      : { type: "string", title: q.header, description: describe(q), oneOf: choices };
    properties[otherFields[q.id]] = {
      type: "string",
      title: `${q.header}: your own answer`,
      description: `Fill this in only if you chose "${OTHER_LABEL}", or to add a note.`,
      maxLength: OTHER_TEXT_MAX,
    };
  }

  const who = options.asker?.trim() || "Someone";
  const ask = questions.length === 1 ? "a quick question" : `${questions.length} quick questions`;
  const context = options.context?.trim();
  const message = options.message?.trim() || `${who} has ${ask} for you.${context ? ` ${context}` : ""}`;
  return { mode: "form", message, requestedSchema: { type: "object", properties, required } };
}

// Returns null when the person declined or cancelled, so "no answer" is never mistaken for an empty one.
export function parseMcpElicitationResult(questions: QuestionSpec[], result: McpElicitationResult | null | undefined): AnswersMap | null {
  if (!result || result.action !== "accept") return null;
  const content = result.content ?? {};
  const otherFields = mcpOtherFields(questions);
  const answers: AnswersMap = {};
  for (const q of questions) {
    const raw = content[q.id];
    const picks = (Array.isArray(raw) ? raw : [raw]).filter((v): v is string => typeof v === "string");
    const typed = content[otherFields[q.id]];
    const hasReservedLabel = q.options.some((o) => o.label === OTHER_VALUE);
    const listed = picks.filter((v) => v !== OTHER_VALUE).map((v) =>
      hasReservedLabel && v === reservedLabelValue(q) ? OTHER_VALUE : v
    );
    const entry = q.options.length
      ? entryFrom(q, listed, typeof typed === "string" ? typed : "")
      : entryFrom(q, [], typeof raw === "string" ? raw : "");
    if (entry) answers[q.id] = entry;
  }
  return answers;
}
