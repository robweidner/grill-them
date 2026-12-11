// The grill builder's form: its shape, the quick-start presets, and the payload it becomes.
import { blankOptions, optionsFrom, toOptions, type Opt } from "@/components/OptionsBuilder";
import { PRESETS, type Preset, type Tone } from "@/lib/share";
import type { QuestionOption, QuestionSpec } from "@/lib/core/types";

export const MAX_QUESTIONS = 5; // POST /api/grill accepts 1 to 5
export const HEADER_MAX = 16; // per question, enforced by the API
const LABEL_MAX = 120;
const DESCRIPTION_MAX = 200;

// Option details the builder does not edit (an AI draft's descriptions). Kept by label and sent back
// only while the label is unchanged.
type Details = Record<string, Pick<QuestionOption, "description" | "recommended">>;

export type QDraft = { key: number; header: string; prompt: string; multi: boolean; options: Opt[]; details?: Details };

export type Form = {
  recipient: string;
  // Set when a buddy chip was tapped. Typing a different name clears it.
  buddyId: string | null;
  // The grill this one follows up on. Sent as parent_grill_id so the two form a thread.
  parent: { id: string; question: string } | null;
  context: string;
  // false: `context` finishes the sentence "To help ...". true: it is sent exactly as written (AI drafts).
  rawContext: boolean;
  questions: QDraft[];
  tone: Tone;
  drafted: "ai" | "fallback" | null;
};

// Keys only need to be unique in this tab. They are React keys, never sent anywhere.
let seq = 0;
export const newQuestion = (init: Partial<Omit<QDraft, "key">> = {}): QDraft =>
  ({ key: ++seq, header: "", prompt: "", multi: false, options: blankOptions(), ...init });

export const blankForm = (tone: Tone): Form =>
  ({ recipient: "", buddyId: null, parent: null, context: "", rawContext: false, questions: [newQuestion()], tone, drafted: null });

export const isDirty = (f: Form) =>
  !!(f.recipient || f.context || f.parent || f.questions.length > 1 || f.questions.some((q) => q.prompt || q.header || q.options.some((o) => o.value)));

type PresetQuestion = { header: string; prompt: string; multi?: boolean; options: string[] };
export type HubPreset = Preset & { questions: PresetQuestion[] };

// The two work presets are full 3-question grills. The personal ones stay one tap, one question.
const EXTENSIVE: Record<string, PresetQuestion[]> = {
  spec: [
    { header: "Who invites", prompt: "Who should be able to invite new teammates?", options: ["Admins only", "Any member", "Any member, with admin approval"] },
    { header: "Invite method", prompt: "How should invites go out in the first release?", multi: true, options: ["Email invite", "Shareable link", "Bulk CSV upload"] },
    { header: "Seat limits", prompt: "What should happen when the team reaches its seat limit?", options: ["Block the invite", "Allow it and bill the extra seat", "Ask an admin to approve"] },
  ],
  intake: [
    { header: "Main outcome", prompt: "What is the main outcome you want from this project?", options: ["More qualified leads", "Faster internal operations", "Lower costs", "Not sure yet, let's discuss"] },
    { header: "Timeline", prompt: "When do you need to see the first results?", options: ["Within 2 weeks", "This quarter", "Next quarter", "No fixed date"] },
    { header: "Decision maker", prompt: "Who signs off on the final deliverable?", options: ["Me", "My manager", "A committee", "Not decided yet"] },
  ],
};

export const HUB_PRESETS: HubPreset[] = PRESETS.map((p) => ({
  ...p,
  questions: EXTENSIVE[p.id] ?? [{ header: "", prompt: p.question, options: p.options }],
}));

export const formFromPreset = (p: HubPreset): Form => ({
  ...blankForm(p.tone),
  recipient: p.recipient,
  context: p.context,
  questions: p.questions.map((q) => newQuestion({ header: q.header, prompt: q.prompt, multi: q.multi === true, options: optionsFrom(q.options) })),
});

// What the form says, ignoring row keys. Two forms with the same signature send the same grill.
export const signature = (f: Form) =>
  JSON.stringify([f.recipient, f.context, f.rawContext, f.tone, f.questions.map((q) => [q.header, q.prompt, q.multi, toOptions(q.options)])]);

const PRESET_SIGNATURES = HUB_PRESETS.map((p) => [p.id, signature(formFromPreset(p))] as const);
export const activePresetId = (f: Form): string | undefined => {
  const sig = signature(f);
  return PRESET_SIGNATURES.find(([, s]) => s === sig)?.[0];
};

// POST /api/ai/draft -> builder rows. A default "Question 2" header is dropped so the server can number it again.
export function questionsFromDraft(specs: QuestionSpec[]): QDraft[] {
  return specs.slice(0, MAX_QUESTIONS).map((s) => {
    const details: Details = {};
    for (const o of s.options ?? []) if (o.description || o.recommended) details[o.label] = { ...(o.description ? { description: o.description } : {}), ...(o.recommended ? { recommended: true } : {}) };
    const header = (s.header ?? "").trim();
    return newQuestion({
      header: /^question \d+$/i.test(header) ? "" : header.slice(0, HEADER_MAX),
      prompt: s.prompt ?? "",
      multi: s.multiSelect === true,
      options: optionsFrom((s.options ?? []).map((o) => o.label)),
      details,
    });
  });
}

export type QuestionPayload = { id: string; header?: string; prompt: string; multiSelect: boolean; allowOther: true; options: QuestionOption[] };

// The questions[] the API accepts, or the first problem to show the person. Untouched extra rows are skipped.
export function buildQuestions(f: Form): { questions: QuestionPayload[]; error?: string } {
  const used = f.questions.filter((q) => q.prompt.trim() || q.header.trim() || toOptions(q.options).length);
  if (!used.length) return { questions: [], error: "Add your question first." };
  const questions: QuestionPayload[] = [];
  for (const [i, q] of used.entries()) {
    const prompt = q.prompt.trim();
    if (!prompt) return { questions: [], error: `Question ${i + 1} needs its question text.` };
    const options: QuestionOption[] = [];
    for (const value of toOptions(q.options)) {
      // The API caps a label at 120 characters. A longer option keeps its full text as the description.
      const long = value.length > LABEL_MAX;
      const label = long ? value.slice(0, LABEL_MAX).trim() : value;
      if (options.some((o) => o.label === label)) continue;
      const extra = q.details?.[value];
      const description = long ? value.slice(0, DESCRIPTION_MAX).trim() : extra?.description?.slice(0, DESCRIPTION_MAX);
      options.push({ label, ...(description ? { description } : {}), ...(extra?.recommended ? { recommended: true } : {}) });
    }
    const header = q.header.trim().slice(0, HEADER_MAX).trim();
    questions.push({ id: `q${i + 1}`, ...(header ? { header } : {}), prompt, multiSelect: q.multi, allowOther: true, options });
  }
  return { questions };
}
