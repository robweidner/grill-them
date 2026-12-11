// What an agent with the MCP tools and no skill learns from the server.
import { addKey, assert, assertEquals, reset, rpc, tables, tool } from "./harness.ts";

// The fields of the create result on main before this branch (99b73d9, supabase/functions/mcp/index.ts).
// Installed skill text reads these names, so the result keeps each of them. webhook_status is there only
// when a webhook was called.
const FIELDS_BEFORE = ["request_id", "read_token", "answer_page_url", "status", "next", "webhook_source"];
const OPERATOR = "11111111-1111-4111-8111-111111111111";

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

Deno.test("the create result keeps every field it had before and adds expires_at", async () => {
  reset();
  const plain = await tool("ask_for_clarification", { question: "Which size?", options: ["S", "M"] });
  assertEquals(plain.isError, false, "isError");
  for (const name of [...FIELDS_BEFORE, "expires_at"]) {
    assert(typeof plain.data[name] === "string" && plain.data[name], `the result holds ${name}: ${JSON.stringify(plain.data[name])}`);
  }
  assert(!("webhook_status" in plain.data), "no webhook_status when no webhook was called");
  assert(String(plain.data.next).includes("get_clarification"), `next names the next tool: ${plain.data.next}`);
  assert(Date.parse(String(plain.data.expires_at)) > Date.now(), `expires_at is a later time: ${plain.data.expires_at}`);
  // The result never held these two names. The create reply of the grill function holds them.
  for (const name of ["status_url", "answer_url"]) {
    assert(!(name in plain.data), `the result does not hold ${name}`);
  }

  // With a webhook, the result also keeps webhook_status.
  Deno.env.set("WEBHOOK_GROK", "https://capture.example.com/hook");
  Deno.env.set("LEGACY_WEBHOOK_USER_IDS", OPERATOR);
  try {
    const sent = await tool("ask_for_clarification", { question: "Which size?", recipient: "grok" }, {
      authorization: "Bearer " + await addKey(OPERATOR),
    });
    assertEquals(sent.isError, false, "isError with a webhook");
    for (const name of [...FIELDS_BEFORE, "expires_at"]) {
      assert(typeof sent.data[name] === "string" && sent.data[name], `the result with a webhook holds ${name}`);
    }
    assertEquals(sent.data.webhook_source, "secret", "webhook_source");
    assertEquals(sent.data.webhook_status, 200, "webhook_status");
  } finally {
    Deno.env.delete("WEBHOOK_GROK");
    Deno.env.delete("LEGACY_WEBHOOK_USER_IDS");
  }
});

Deno.test("each tool description and the server instructions say Clarification, Asker and Recipient", async () => {
  const { tools } = await rpc("tools/list");
  const { instructions } = await rpc("initialize", { protocolVersion: "2025-06-18" });
  assertEquals(tools.map((t: { name: string }) => t.name), ["ask_for_clarification", "get_clarification"], "the two tools");
  const texts: [string, string][] = [
    ["the ask_for_clarification description", tools[0].description],
    ["the get_clarification description", tools[1].description],
    ["the initialize instructions", instructions],
  ];
  const missing: string[] = [];
  for (const [where, text] of texts) {
    // A whole word. The tool names ask_for_clarification and get_clarification do not count.
    for (const word of ["clarification", "asker", "recipient"]) {
      if (!new RegExp(`\\b${word}\\b`, "i").test(text)) missing.push(`${where} does not say ${word}`);
    }
  }
  assertEquals(missing, [], "glossary words that are missing");
});

Deno.test("the tool descriptions and the server instructions use no retired word and keep the status words", async () => {
  const { tools } = await rpc("tools/list");
  const { instructions } = await rpc("initialize", { protocolVersion: "2025-06-18" });
  const texts = [...descriptions(tools), ["initialize.instructions", instructions] as [string, string]];
  for (const [path, text] of texts) {
    const hit = text.match(RETIRED);
    assert(!hit, `${path} uses the retired word "${hit?.[0]}": ${text}`);
  }
  for (const status of ["pending", "answered", "expired"]) {
    assert(tools[1].description.includes(status), `get_clarification keeps the status word ${status}`);
  }
});
