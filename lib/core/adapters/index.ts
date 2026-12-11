// Grill Them open core (MIT). Zero dependencies.
// One grill, six harnesses. Every adapter keeps the options clickable and keeps a "type your own"
// escape hatch, so a question never degrades into plain text.
import type { QuestionSpec } from "../types";
import { normalizeQuestions } from "../types";
import { compileClaudeCode, type ClaudeCodeCompiled } from "./claude-code";
import { compileCodex, type CodexCompiled } from "./codex";
import { compileGrokBot, type GrokBotCompiled } from "./grok-bot";
import { compileMcpElicitation, type McpElicitationParams } from "./mcp-elicitation";
import { compileSlack, type SlackCompiled } from "./slack";

export * from "./shared";
export * from "./mcp-elicitation";
export * from "./claude-code";
export * from "./codex";
export * from "./grok-bot";
export * from "./slack";

export const HARNESSES = ["web", "mcp-elicitation", "claude-code", "codex", "grok-bot", "slack"] as const;
export type Harness = (typeof HARNESSES)[number];

// A grill as the API returns it: the legacy question + options, the new questions[], or both.
export type Grill = {
  request_id?: string;
  asker?: string;
  context?: string | null;
  question?: string;
  options?: string[] | null;
  questions?: QuestionSpec[] | null;
  answer_url?: string;
  answer_page_url?: string;
  // Grok Bot only: the host a card may reply to, when it is not grillthem.app.
  answer_host?: string;
};

// The web harness is the stepped answer page: it renders the normalized questions itself.
export type WebCompiled = { questions: QuestionSpec[]; answer_page_url: string | null };

export type Compiled = {
  web: WebCompiled;
  "mcp-elicitation": McpElicitationParams;
  "claude-code": ClaudeCodeCompiled;
  codex: CodexCompiled;
  "grok-bot": GrokBotCompiled;
  slack: SlackCompiled;
};

function need<T>(value: T | null | undefined, field: string, harness: Harness): T {
  if (value == null || value === "") throw new Error(`compileForHarness(${harness}): grill.${field} is required`);
  return value;
}

export function compileForHarness<H extends Harness>(harness: H, grill: Grill): Compiled[H];
export function compileForHarness(harness: Harness, grill: Grill): Compiled[Harness] {
  const questions = normalizeQuestions({ question: grill.question, options: grill.options, questions: grill.questions });
  if (questions.length === 0) throw new Error(`compileForHarness(${harness}): the grill has no question`);
  const asker = grill.asker?.trim() || "Someone";

  switch (harness) {
    case "web":
      return { questions, answer_page_url: grill.answer_page_url ?? null };
    case "mcp-elicitation":
      return compileMcpElicitation(questions, { asker, context: grill.context });
    case "claude-code":
      return compileClaudeCode(questions);
    case "codex":
      return compileCodex(questions);
    case "grok-bot":
      return compileGrokBot(questions, {
        request_id: need(grill.request_id, "request_id", harness),
        asker,
        context: grill.context,
        answer_url: need(grill.answer_url, "answer_url", harness),
        answer_page_url: grill.answer_page_url,
        answer_host: grill.answer_host,
        legacy: !Array.isArray(grill.questions) || grill.questions.length === 0,
      });
    case "slack":
      return compileSlack(questions, { request_id: need(grill.request_id, "request_id", harness), asker, context: grill.context });
    default:
      throw new Error(`compileForHarness: unknown harness "${String(harness)}"`);
  }
}
