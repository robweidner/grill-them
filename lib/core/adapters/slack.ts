// Grill Them open core (MIT). Zero dependencies.
// QuestionSpec[] <-> Slack Block Kit.
//   One question:      a message with a button per option and an "Other…" button that opens a modal.
//   Several questions: a modal with one select per question. Choosing "Other" dispatches a block
//                      action, and buildSlackModalWithOther() returns the view for views.update with
//                      a text input added under that question.
// Option values are positions ("opt:2"), never labels, so Slack's 75-character text limits cannot
// corrupt an answer. The answer token never goes into a block or private_metadata: keep it server-side
// and look it up by request_id.
import type { AnswerEntry, AnswersMap, QuestionOption, QuestionSpec } from "../types";
import { OTHER_LABEL, OTHER_TEXT_MAX, OTHER_VALUE, clip, entryFrom, rankOptions, shownLabel } from "./shared";

export const SLACK_IDS = {
  pick: "grill_pick",
  check: "grill_check",
  send: "grill_send",
  other: "grill_other",
  open: "grill_open",
  select: "grill_select",
  otherText: "grill_other_text",
  modal: "grill_answers",
} as const;

const LIMITS = { buttonText: 75, optionText: 75, sectionText: 3000, label: 2000, title: 24, actions: 25, checkboxes: 10 } as const;

export type SlackContext = { request_id: string; asker?: string; context?: string | null };

type PlainText = { type: "plain_text"; text: string; emoji?: boolean };
type Mrkdwn = { type: "mrkdwn"; text: string };
type SlackOption = { text: PlainText; value: string; description?: PlainText };
type Button = { type: "button"; action_id: string; text: PlainText; value: string; style?: "primary" };
type StaticSelect = { type: "static_select"; action_id: string; placeholder: PlainText; options: SlackOption[]; initial_option?: SlackOption };
type MultiSelect = { type: "multi_static_select"; action_id: string; placeholder: PlainText; options: SlackOption[]; initial_options?: SlackOption[] };
type Checkboxes = { type: "checkboxes"; action_id: string; options: SlackOption[]; initial_options?: SlackOption[] };
type TextInput = { type: "plain_text_input"; action_id: string; multiline: boolean; max_length: number; placeholder: PlainText; initial_value?: string };

export type SlackBlock =
  | { type: "section"; block_id?: string; text: Mrkdwn }
  | { type: "context"; elements: Mrkdwn[] }
  | { type: "actions"; block_id: string; elements: (Button | Checkboxes)[] }
  | { type: "input"; block_id: string; dispatch_action?: boolean; optional?: boolean; label: PlainText; element: StaticSelect | MultiSelect | Checkboxes | TextInput };

export type SlackModalView = {
  type: "modal";
  callback_id: string;
  private_metadata: string;
  title: PlainText;
  submit: PlainText;
  close: PlainText;
  blocks: SlackBlock[];
};

// view.state.values from a block_actions or view_submission payload.
export type SlackStateValues = Record<string, Record<string, {
  selected_option?: { value: string } | null;
  selected_options?: { value: string }[] | null;
  value?: string | null;
}>>;

export type SlackCompiled =
  | { surface: "message"; text: string; blocks: SlackBlock[]; otherModal: SlackModalView }
  | { surface: "modal"; text: string; blocks: SlackBlock[]; view: SlackModalView };

const plain = (text: string, max: number): PlainText => ({ type: "plain_text", text: clip(text, max), emoji: true });
// Question text comes from another person's agent: escape it so it cannot ping a channel or forge a link.
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mrkdwn = (text: string): Mrkdwn => ({ type: "mrkdwn", text: clip(text, LIMITS.sectionText) });

const optionValue = (question: QuestionSpec, option: QuestionOption) => `opt:${question.options.indexOf(option)}`;
const questionBlock = (question: QuestionSpec) => `q:${question.id}`;
const otherBlock = (question: QuestionSpec) => `q:${question.id}:other`;
const messageBlock = (ctx: SlackContext, question: QuestionSpec) => `grill:${ctx.request_id}:${question.id}`;

function slackOption(question: QuestionSpec, option: QuestionOption): SlackOption {
  return {
    text: plain(shownLabel(option), LIMITS.optionText),
    value: optionValue(question, option),
    ...(option.description ? { description: plain(option.description, LIMITS.optionText) } : {}),
  };
}
const otherOption = (): SlackOption => ({ text: plain(OTHER_LABEL, LIMITS.optionText), value: OTHER_VALUE });

function intro(questions: QuestionSpec[], ctx: SlackContext): SlackBlock[] {
  const who = escape(ctx.asker?.trim() || "Someone");
  const lead = questions.length === 1
    ? `*Quick question from ${who}*\n${escape(questions[0].prompt)}`
    : `*${questions.length} quick questions from ${who}*`;
  const context = ctx.context?.trim();
  return [
    { type: "section", text: mrkdwn(lead) },
    ...(context ? [{ type: "context" as const, elements: [mrkdwn(escape(context))] }] : []),
  ];
}

// The one-question message. Single-select: tap a button to answer. Multi-select: tick boxes, then Send.
export function buildSlackMessage(question: QuestionSpec, ctx: SlackContext): SlackBlock[] {
  const options = rankOptions(question);
  const details = options.filter((o) => o.description).map((o) => `• *${escape(o.label)}*: ${escape(o.description ?? "")}`);
  const other: Button = { type: "button", action_id: SLACK_IDS.other, text: plain("Other…", LIMITS.buttonText), value: OTHER_VALUE };

  let elements: (Button | Checkboxes)[];
  let hint: string;
  if (question.multiSelect && options.length > 0 && options.length <= LIMITS.checkboxes) {
    elements = [
      { type: "checkboxes", action_id: SLACK_IDS.check, options: options.map((o) => slackOption(question, o)) },
      { type: "button", action_id: SLACK_IDS.send, text: plain("Send answer", LIMITS.buttonText), value: "send", style: "primary" },
      other,
    ];
    hint = "Tick every one that fits, then Send answer. Other… lets you type your own.";
  } else {
    elements = [
      ...options.slice(0, LIMITS.actions - 1).map((o): Button => ({
        type: "button",
        action_id: `${SLACK_IDS.pick}:${question.options.indexOf(o)}`,
        text: plain(shownLabel(o), LIMITS.buttonText),
        value: optionValue(question, o),
        ...(o.recommended ? { style: "primary" as const } : {}),
      })),
      other,
    ];
    hint = options.length > 0 ? "Tap a choice. Other… lets you type your own." : "Tap Other… to type your answer.";
  }

  return [
    ...intro([question], ctx),
    ...(details.length > 0 ? [{ type: "section" as const, text: mrkdwn(details.join("\n")) }] : []),
    { type: "actions", block_id: messageBlock(ctx, question), elements },
    { type: "context", elements: [mrkdwn(hint)] },
  ];
}

// The launcher for a multi-question grill. Its button opens the modal (views.open needs a trigger_id).
export function buildSlackLauncher(questions: QuestionSpec[], ctx: SlackContext): SlackBlock[] {
  const headers = questions.map((q) => escape(q.header)).join(" · ");
  return [
    ...intro(questions, ctx),
    { type: "context", elements: [mrkdwn(headers)] },
    {
      type: "actions",
      block_id: `grill:${ctx.request_id}`,
      elements: [{ type: "button", action_id: SLACK_IDS.open, text: plain(`Answer ${questions.length} questions`, LIMITS.buttonText), value: ctx.request_id, style: "primary" }],
    },
  ];
}

function textInput(question: QuestionSpec, label: string, initial?: string): SlackBlock {
  return {
    type: "input",
    block_id: otherBlock(question),
    label: plain(label, LIMITS.label),
    element: {
      type: "plain_text_input",
      action_id: SLACK_IDS.otherText,
      multiline: true,
      max_length: OTHER_TEXT_MAX,
      placeholder: plain("Type a short reply", 150),
      ...(initial ? { initial_value: initial } : {}),
    },
  };
}

function picksFrom(values: SlackStateValues | undefined, blockId: string): string[] {
  const out: string[] = [];
  for (const state of Object.values(values?.[blockId] ?? {})) {
    if (state?.selected_option?.value) out.push(state.selected_option.value);
    for (const o of state?.selected_options ?? []) if (o?.value) out.push(o.value);
  }
  return out;
}

const typedFrom = (values: SlackStateValues | undefined, blockId: string) => values?.[blockId]?.[SLACK_IDS.otherText]?.value?.trim() ?? "";

// Ids of the questions whose current selection includes "Other".
export function slackOtherOpen(questions: QuestionSpec[], values: SlackStateValues | undefined): string[] {
  return questions.filter((q) => picksFrom(values, questionBlock(q)).includes(OTHER_VALUE)).map((q) => q.id);
}

function modal(ctx: SlackContext, title: string, blocks: SlackBlock[], questionIds: string[]): SlackModalView {
  return {
    type: "modal",
    callback_id: SLACK_IDS.modal,
    private_metadata: JSON.stringify({ request_id: ctx.request_id, questions: questionIds }),
    title: plain(title, LIMITS.title),
    submit: plain("Send answers", LIMITS.title),
    close: plain("Cancel", LIMITS.title),
    blocks,
  };
}

// The multi-question modal. Pass `values` (view.state.values) to carry current selections into the
// rebuilt view and to show a text input under every question whose selection includes "Other".
export function buildSlackModal(questions: QuestionSpec[], ctx: SlackContext, values?: SlackStateValues): SlackModalView {
  const open = new Set(slackOtherOpen(questions, values));
  const blocks: SlackBlock[] = [...intro(questions, ctx)];

  for (const q of questions) {
    if (q.options.length === 0) {
      blocks.push(textInput(q, q.prompt, typedFrom(values, otherBlock(q))));
      continue;
    }
    const options = [...rankOptions(q).map((o) => slackOption(q, o)), otherOption()];
    const picked = new Set(picksFrom(values, questionBlock(q)));
    const initial = options.filter((o) => picked.has(o.value));
    let element: StaticSelect | MultiSelect | Checkboxes;
    if (!q.multiSelect) {
      element = { type: "static_select", action_id: SLACK_IDS.select, placeholder: plain("Choose one", 150), options, ...(initial[0] ? { initial_option: initial[0] } : {}) };
    } else if (options.length <= LIMITS.checkboxes) {
      element = { type: "checkboxes", action_id: SLACK_IDS.select, options, ...(initial.length > 0 ? { initial_options: initial } : {}) };
    } else {
      element = { type: "multi_static_select", action_id: SLACK_IDS.select, placeholder: plain("Choose any", 150), options, ...(initial.length > 0 ? { initial_options: initial } : {}) };
    }
    // dispatch_action sends a block_actions payload on every change, which is the cue to call views.update.
    blocks.push({ type: "input", block_id: questionBlock(q), dispatch_action: true, label: plain(q.prompt, LIMITS.label), element });
    if (open.has(q.id)) blocks.push(textInput(q, `${q.header}: your own answer`, typedFrom(values, otherBlock(q))));
  }

  const title = questions.length === 1 ? "Quick question" : "Quick questions";
  return modal(ctx, title, blocks, questions.map((q) => q.id));
}

// For views.update after a block_actions payload from the modal: `values` is payload.view.state.values.
export function buildSlackModalWithOther(questions: QuestionSpec[], ctx: SlackContext, values: SlackStateValues): SlackModalView {
  return buildSlackModal(questions, ctx, values);
}

// The modal behind the "Other…" button on a one-question message.
export function buildSlackOtherModal(question: QuestionSpec, ctx: SlackContext): SlackModalView {
  return modal(ctx, "Your answer", [...intro([question], ctx), textInput(question, "Your own answer")], [question.id]);
}

function toEntry(question: QuestionSpec, picks: string[], typed: string): AnswerEntry | null {
  const labels = picks
    .map((v) => (v === OTHER_VALUE ? null : question.options[Number(v.replace(/^opt:/, ""))]?.label))
    .filter((v): v is string => typeof v === "string");
  return entryFrom(question, labels, typed);
}

// view_submission: pass payload.view.state.values. Works for both modals.
export function parseSlackViewSubmission(questions: QuestionSpec[], values: SlackStateValues | undefined): AnswersMap {
  const answers: AnswersMap = {};
  for (const q of questions) {
    const entry = toEntry(q, picksFrom(values, questionBlock(q)), typedFrom(values, otherBlock(q)));
    if (entry) answers[q.id] = entry;
  }
  return answers;
}

export type SlackMessageAction =
  | { kind: "answer"; request_id: string; answers: AnswersMap }
  | { kind: "open_other"; request_id: string }
  | { kind: "open_modal"; request_id: string }
  | { kind: "ignore" };

// block_actions from a message built by buildSlackMessage or buildSlackLauncher.
export function parseSlackMessageAction(
  questions: QuestionSpec[],
  payload: { actions?: { action_id?: string; block_id?: string; value?: string }[]; state?: { values?: SlackStateValues } },
): SlackMessageAction {
  const action = payload.actions?.[0];
  const [prefix, request_id, ...rest] = (action?.block_id ?? "").split(":");
  if (!action?.action_id || prefix !== "grill" || !request_id) return { kind: "ignore" };
  if (action.action_id === SLACK_IDS.open) return { kind: "open_modal", request_id };
  if (action.action_id === SLACK_IDS.other) return { kind: "open_other", request_id };

  const question = questions.find((q) => q.id === rest.join(":"));
  if (!question) return { kind: "ignore" };
  let picks: string[];
  if (action.action_id.startsWith(`${SLACK_IDS.pick}:`)) picks = [action.value ?? ""];
  else if (action.action_id === SLACK_IDS.send) picks = picksFrom(payload.state?.values, action.block_id ?? "");
  else return { kind: "ignore" }; // a checkbox was ticked: wait for Send

  const entry = toEntry(question, picks, "");
  return entry ? { kind: "answer", request_id, answers: { [question.id]: entry } } : { kind: "ignore" };
}

export function compileSlack(questions: QuestionSpec[], ctx: SlackContext): SlackCompiled {
  // The notification text is deliberately generic: it shows in previews and on lock screens.
  const text = questions.length === 1 ? "A quick question for you" : "A few quick questions for you";
  if (questions.length === 1) {
    return { surface: "message", text, blocks: buildSlackMessage(questions[0], ctx), otherModal: buildSlackOtherModal(questions[0], ctx) };
  }
  return { surface: "modal", text, blocks: buildSlackLauncher(questions, ctx), view: buildSlackModal(questions, ctx) };
}
