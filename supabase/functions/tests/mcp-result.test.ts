// What an agent with the MCP tools and no skill learns from the server.
import { assert, assertEquals, reset, rpc, tables, tool } from "./harness.ts";

// Product nouns that the glossary retired. Field names such as parent_grill_id are not words, so they do not match.
const RETIRED =
  /\b(grills?|humans?|providers?|senders?|requesters?|answerers?|respondents?|budd(y|ies)|forms?|questionnaires?)\b/i;

function descriptions(value: unknown, path = "tools"): [string, string][] {
  if (Array.isArray(value)) return value.flatMap((v, i) => descriptions(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) =>
    key === "description" && typeof v === "string" ? [[path, v]] : descriptions(v, `${path}.${key}`)
  );
}

Deno.test("the create result carries expires_at and the names that installed skills read", async () => {
  reset();
  const res = await tool("ask_for_clarification", { question: "Which size?", options: ["S", "M"] });
  assertEquals(res.isError, false, "isError");
  const row = tables.grills[0];
  assertEquals(res.data.request_id, row.id, "request_id");
  assertEquals(res.data.expires_at, row.expires_at, "expires_at");
  assert(typeof res.data.read_token === "string" && res.data.read_token.length >= 20, "read_token");
  assert(String(res.data.answer_page_url).includes(`/a/${row.id}?t=`), "answer_page_url");
  assertEquals(res.data.status, "pending", "status");
  assertEquals(res.data.webhook_source, "none", "webhook_source");
});

Deno.test("the tool descriptions and the server instructions use the glossary words", async () => {
  const { tools } = await rpc("tools/list");
  const { instructions } = await rpc("initialize", { protocolVersion: "2025-06-18" });
  const texts = [...descriptions(tools), ["initialize.instructions", instructions] as [string, string]];
  for (const [path, text] of texts) {
    const hit = text.match(RETIRED);
    assert(!hit, `${path} uses the retired word "${hit?.[0]}": ${text}`);
  }
  const [ask, get] = tools;
  for (const word of ["clarification", "recipient"]) {
    assert(ask.description.toLowerCase().includes(word), `ask_for_clarification names the ${word}`);
    assert(get.description.toLowerCase().includes(word), `get_clarification names the ${word}`);
  }
  assert(instructions.toLowerCase().includes("asker"), "the instructions name the asker");
  for (const status of ["pending", "answered", "expired"]) {
    assert(get.description.includes(status), `get_clarification keeps the status word ${status}`);
  }
});
