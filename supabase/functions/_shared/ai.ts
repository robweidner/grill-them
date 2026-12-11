// Edge Function copy of lib/cloud/ai.ts. Deploys upload only supabase/functions, so this cannot be imported
// from lib/. Keep everything below these two lines the same as that file (ai.ts differs in one import).
import process from "node:process";
import { field, normalizeQuestionsInput, record } from "./schema.ts";
type Draft = { goal: string; recipient?: string; tone?: string; size?: number };
async function generate(system: string, data: unknown, timeout: number) {
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key) throw Error("unconfigured");
  const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({
      model: process.env.AI_GATEWAY_MODEL || "anthropic/claude-haiku-4.5",
      messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(data) }],
      response_format: { type: "json_object" },
      max_tokens: 3000,
    }),
  });
  if (!res.ok) throw Error("generation_failed");
  return record(JSON.parse((await res.json()).choices[0].message.content));
}
export async function draftQuestionsWithAI(input: Draft) {
  const count = input.size ?? 1;
  try {
    const result = await generate(
      "Return JSON {context,questions}. Write the requested number of concise questions with header (16 chars max), prompt, options (2-4 objects with label), allowOther:true.",
      input,
      6000,
    );
    const questions = normalizeQuestionsInput(result);
    if (questions.length !== count) throw Error("invalid_count");
    return { questions, context: field(result.context, 4000), poweredBy: "ai" as const };
  } catch {
    const prompts = [
      "Which outcome matters most?",
      "What is the timing?",
      "What should we prioritize?",
      "Which constraint matters most?",
      "How should we follow up?",
    ];
    const choices = [
      ["Decide now", "Explore options", "Get more information"],
      ["Today", "This week", "Flexible"],
      ["Quality", "Speed", "Cost"],
      ["Budget", "Availability", "Deadline"],
      ["Written summary", "Quick call", "Detailed proposal"],
    ];
    return {
      questions: normalizeQuestionsInput(
        prompts.slice(0, count).map((prompt, i) => ({ prompt, options: choices[i] })),
      ),
      context: input.goal,
      poweredBy: "fallback" as const,
    };
  }
}
export async function suggestOptionsWithAI(prompt: string, context?: string) {
  try {
    const result = await generate(
      "Return JSON {options:[{label}]} with exactly three short distinct answers to the supplied question.",
      { prompt, context },
      4000,
    );
    const options = normalizeQuestionsInput([{ prompt, options: result.options }])[0].options;
    return options.length === 3 ? options : [];
  } catch {
    return [];
  }
}
