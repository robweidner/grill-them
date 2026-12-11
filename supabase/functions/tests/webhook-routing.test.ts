// Which caller can reach a webhook when it names a recipient.
import {
  addContact,
  addKey,
  assert,
  assertEquals,
  create,
  outbound,
  outside,
  reset,
  settle,
  tables,
  tool,
} from "./harness.ts";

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
  await settle();
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
  assertEquals(tables.grills.length, 1, "clarifications created");
});

Deno.test("the same holds through the MCP tool, and the result says that no webhook was called", async () => {
  await setup();
  const res = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" });
  assertEquals(res.isError, false, "isError");
  assertEquals(res.data.webhook_source, "none", "webhook_source");
  assert(String(res.data.next).startsWith("No webhook was called."), `next says no webhook: ${res.data.next}`);
  await settle();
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

Deno.test("the MCP result says that the webhook accepted the clarification only when it did", async () => {
  const { operatorKey, memberKey } = await setup();
  const operator = { authorization: "Bearer " + operatorKey };
  const accepted = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" }, operator);
  assertEquals(accepted.data.webhook_source, "secret", "webhook_source");
  assertEquals(accepted.data.webhook_status, 200, "webhook_status");
  assert(String(accepted.data.next).startsWith("The recipient's webhook accepted"), `next: ${accepted.data.next}`);

  // The webhook answers with an error. The route was chosen, but nothing was delivered.
  outside.status = 500;
  const refused = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" }, operator);
  assertEquals(refused.data.webhook_source, "secret", "webhook_source");
  assertEquals(refused.data.webhook_status, 500, "webhook_status");
  assert(String(refused.data.next).startsWith("The recipient's webhook did not accept"), `next: ${refused.data.next}`);
  assert(String(refused.data.next).includes("Share answer_page_url with the recipient yourself"), "next says to share the link");

  // The connection to a contact webhook fails, because the test runs with no network.
  addContact(MEMBER, "grok", { channel_type: "webhook", webhook_url: "https://bot.example.com/in" });
  const failed = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" }, {
    authorization: "Bearer " + memberKey,
  });
  assertEquals(failed.data.webhook_source, "buddy", "webhook_source");
  assertEquals(failed.data.webhook_status, "failed", "webhook_status");
  assert(String(failed.data.next).startsWith("The recipient's webhook did not accept"), `next: ${failed.data.next}`);
});

// This test proves the route only. It does not prove a delivery, and it passes when every contact delivery fails.
// A contact webhook must be a public https address, and the connection is pinned to the address that passed
// that check (_shared/webhook.ts). A receiver on this machine has no such address, so no local receiver can
// take a delivery unless the check is made weaker. Prove one delivery on a test project with a public receiver.
Deno.test("an account with a key is routed to the webhook of its own contact, and not to the function secret", async () => {
  const { memberKey } = await setup();
  addContact(MEMBER, "grok", {
    channel_type: "webhook",
    webhook_url: "https://bot.example.com/in",
    webhook_secret: "contact-secret",
  });
  const res = await create(ask, { authorization: "Bearer " + memberKey });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "buddy", "webhook_source");
  assertEquals(res.json.webhook_auth, "bearer", "webhook_auth: the secret of the contact is used");
  // The test runs with no network, so the lookup of the contact's host fails before any connection.
  assertEquals(res.json.webhook_status, "failed", "webhook_status");
  await settle();
  assertEquals(outbound.length, 0, "requests that reached the function-secret capture endpoint");
});

Deno.test("an account that is not an operator cannot reach a function-secret webhook", async () => {
  const { memberKey } = await setup();
  const res = await create(ask, { authorization: "Bearer " + memberKey });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "none", "webhook_source");
  await settle();
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
});

Deno.test("the demo still creates a clarification", async () => {
  await setup();
  const res = await create({ source: "try_it", asker: "ignored", question: "ignored" });
  assertEquals(res.status, 201, "status");
  assertEquals(res.json.webhook_source, "none", "webhook_source");
  assert(typeof res.json.answer_page_url === "string", "answer_page_url");
  await settle();
  assertEquals(outbound.length, 0, "requests that reached the capture endpoint");
});
