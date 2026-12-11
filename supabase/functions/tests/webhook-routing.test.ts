// Which caller can reach a webhook when it names a recipient.
import { addContact, addKey, assert, assertEquals, create, outbound, reset, tables, tool } from "./harness.ts";

const OPERATOR = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";
const CAPTURE = "https://capture.example.com/hook";
const ask = { asker: "Test agent", question: "Which size?", recipient: "grok" };

async function setup() {
  reset();
  Deno.env.set("WEBHOOK_GROK", CAPTURE);
  Deno.env.set("LEGACY_WEBHOOK_USER_IDS", OPERATOR);
  return { operatorKey: await addKey(OPERATOR), memberKey: await addKey(MEMBER) };
}

Deno.test("a caller with no credential cannot reach a function-secret webhook", async () => {
  await setup();
  const res = await create(ask);
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "none", "webhook_source");
  assert(!("webhook_status" in res.json), "no webhook_status in the reply");
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
  assertEquals(tables.grills.length, 1, "clarifications created");
});

Deno.test("the same holds through the MCP tool, and the result says that no webhook was called", async () => {
  await setup();
  const res = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" });
  assertEquals(res.isError, false, "isError");
  assertEquals(res.data.webhook_source, "none", "webhook_source");
  assert(String(res.data.next).startsWith("No webhook was called."), `next says no webhook: ${res.data.next}`);
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
});

Deno.test("an operator account with a key reaches the function-secret webhook", async () => {
  const { operatorKey } = await setup();
  const res = await create(ask, { authorization: "Bearer " + operatorKey });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "secret", "webhook_source");
  assertEquals(res.json.webhook_status, 200, "webhook_status");
  assertEquals(outbound.map((r) => r.url), [CAPTURE], "requests that reached the capture endpoint");
  assertEquals(JSON.parse(outbound[0].body).request_id, res.json.request_id, "request_id in the webhook body");
});

Deno.test("the MCP result names the webhook when one was called", async () => {
  const { operatorKey } = await setup();
  const res = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" }, {
    authorization: "Bearer " + operatorKey,
  });
  assertEquals(res.data.webhook_source, "secret", "webhook_source");
  assert(String(res.data.next).includes("went to the recipient's webhook"), `next: ${res.data.next}`);
});

Deno.test("an account with a key reaches the webhook of its own contact", async () => {
  const { memberKey } = await setup();
  addContact(MEMBER, "grok", { channel_type: "webhook", webhook_url: "https://bot.example.com/in" });
  const res = await create(ask, { authorization: "Bearer " + memberKey });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "buddy", "webhook_source");
  // The test runs with no network, so the pinned connection to the contact fails. The attempt is the proof.
  assertEquals(res.json.webhook_status, "failed", "webhook_status");
  assertEquals(outbound.length, 0, "requests that reached the function-secret capture endpoint");
});

Deno.test("an account that is not an operator cannot reach a function-secret webhook", async () => {
  const { memberKey } = await setup();
  const res = await create(ask, { authorization: "Bearer " + memberKey });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "none", "webhook_source");
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
});

Deno.test("the demo still creates a clarification", async () => {
  await setup();
  const res = await create({ source: "try_it", asker: "ignored", question: "ignored" });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "none", "webhook_source");
  assert(typeof res.json.answer_page_url === "string", "answer_page_url");
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
});
