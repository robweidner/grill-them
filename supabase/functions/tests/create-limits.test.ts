// The hourly limits on creation, and what they must not touch.
import {
  addKey,
  addSession,
  assert,
  assertEquals,
  call,
  create,
  forwarded,
  outbound,
  reset,
  settle,
  shared,
  tables,
  tool,
} from "./harness.ts";

const { addressBucket, callerHash } = await shared("backend");

const ACCOUNT = "33333333-3333-4333-8333-333333333333";
const OPERATOR = "11111111-1111-4111-8111-111111111111";
const HOME = "203.0.113.5";
const OFFICE = "203.0.113.6";
const ask = { asker: "Test agent", question: "Which size?", options: ["S", "M"] };
const SECRETS = [
  "AI_GATEWAY_API_KEY",
  "CREATE_LIMIT_ANONYMOUS",
  "CREATE_LIMIT_ACCOUNT",
  "CREATE_LIMIT_EMAIL",
  "RESEND_API_KEY",
  "WEBHOOK_GROK",
  "LEGACY_WEBHOOK_USER_IDS",
];

function setup(limits: Record<string, string> = {}) {
  reset();
  for (const name of SECRETS) Deno.env.delete(name);
  Deno.env.set("CALLER_HASH_SECRET", "test-caller-hash-secret");
  for (const [name, value] of Object.entries(limits)) Deno.env.set(name, value);
}

async function createTimes(count: number, body: Record<string, unknown>, headers: Record<string, string>) {
  for (let i = 0; i < count; i++) {
    const res = await create(body, headers);
    assertEquals(res.status, 201, `status of create ${i + 1}`);
  }
}

function assertRefused(res: Awaited<ReturnType<typeof create>>, words: string) {
  assertEquals(res.status, 429, "status");
  assertEquals(res.json.error, "rate_limited", "error");
  assert(String(res.json.detail).includes(words), `detail names the limit: ${res.json.detail}`);
  const seconds = Number(res.json.retry_after_seconds);
  assert(Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600, `retry_after_seconds: ${seconds}`);
  assertEquals(res.headers.get("retry-after"), String(seconds), "Retry-After header");
}

const mailSent = () => outbound.filter((request) => request.url.startsWith("https://api.resend.com/")).length;

// Runs the work with the clock stopped at one time. `new Date()` and `Date.now()` both give that time.
async function atTime<T>(iso: string, work: () => Promise<T>): Promise<T> {
  const RealDate = Date;
  const fixed = RealDate.parse(iso);
  class FixedDate extends RealDate {
    // deno-lint-ignore no-explicit-any
    constructor(...args: any[]) {
      super(...((args.length ? args : [fixed]) as [number]));
    }
    static override now() {
      return fixed;
    }
  }
  globalThis.Date = FixedDate as DateConstructor;
  try {
    return await work();
  } finally {
    globalThis.Date = RealDate;
  }
}

Deno.test("a caller with no credential creates up to the limit, then gets 429 with a reason and a retry time", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "3" });
  await createTimes(3, ask, forwarded(HOME));
  const res = await create(ask, forwarded(HOME));
  assertRefused(res, "limit of 3 clarifications in one hour with no API key");
  assert(/Try again in \d+ minutes?, or use an API key\.$/.test(String(res.json.detail)), "detail says when to retry");
  assertEquals(tables.grills.length, 3, "clarifications created");
});

Deno.test("the default limit for a caller with no credential is 30 in one hour", async () => {
  setup();
  await createTimes(30, ask, forwarded(HOME));
  assertRefused(await create(ask, forwarded(HOME)), "limit of 30 clarifications");
});

Deno.test("the count ignores source and includes the demo", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "3" });
  await createTimes(1, ask, forwarded(HOME));
  await createTimes(1, { source: "try_it" }, forwarded(HOME));
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME));
  assertEquals(viaTool.isError, false, "the MCP create is allowed");
  assertRefused(await create({ source: "try_it" }, forwarded(HOME)), "limit of 3");
  const refused = await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME));
  assertEquals(refused.isError, true, "the MCP create is refused");
  assertEquals(refused.data.error, "rate_limited", "the MCP result carries the error");
  assert(Number(refused.data.retry_after_seconds) >= 1, "the MCP result carries the retry time");
});

Deno.test("the retry time follows the oldest create, and the caller can create again after it", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "2" });
  await createTimes(2, ask, forwarded(HOME));
  tables.grills[0].created_at = new Date(Date.now() - 50 * 60000).toISOString();
  const res = await create(ask, forwarded(HOME));
  assertRefused(res, "limit of 2");
  const seconds = Number(res.json.retry_after_seconds);
  assert(seconds > 590 && seconds <= 600, `about ten minutes remain: ${seconds}`);
  assert(String(res.json.detail).includes("Try again in 10 minutes"), `detail: ${res.json.detail}`);
  tables.grills[0].created_at = new Date(Date.now() - 61 * 60000).toISOString();
  assertEquals((await create(ask, forwarded(HOME))).status, 201, "status after the oldest create left the hour");
});

Deno.test("a caller over the limit can still poll, and the recipient can still answer", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "1" });
  const made = await create(ask, forwarded(HOME));
  assertEquals(made.status, 201, "status of the first create");
  assertRefused(await create(ask, forwarded(HOME)), "limit of 1");
  const target = `status?id=${made.json.request_id}&r=${made.json.read_token}`;
  const poll = await call(target, { headers: forwarded(HOME) });
  assertEquals(poll.status, 200, "status poll");
  assertEquals((await poll.json()).status, "pending", "status before the answer");
  const answer = await call("answer", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + made.json.answer_token, ...forwarded(HOME) },
    body: JSON.stringify({ request_id: made.json.request_id, answer: "M" }),
  });
  assertEquals(answer.status, 200, "answer");
  await settle();
  const after = await (await call(target, { headers: forwarded(HOME) })).json();
  assertEquals(after.status, "answered", "status after the answer");
});

Deno.test("two callers behind a forwarder are counted apart, by the create call and by the MCP tool", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "2" });
  await createTimes(2, ask, forwarded(HOME));
  assertRefused(await create(ask, forwarded(HOME)), "limit of 2");
  assertEquals((await create(ask, forwarded(OFFICE))).status, 201, "another address is not affected");

  setup({ CREATE_LIMIT_ANONYMOUS: "2" });
  for (let i = 0; i < 2; i++) {
    const res = await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME));
    assertEquals(res.isError, false, `MCP create ${i + 1} from the first address`);
  }
  const third = await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME));
  assertEquals(third.data.error, "rate_limited", "the first address is over the limit through MCP");
  const other = await tool("ask_for_clarification", { question: ask.question }, forwarded(OFFICE));
  assertEquals(other.isError, false, "another address is not affected through MCP");
  assertEquals(tables.grills[0].caller_hash, await callerHash(HOME), "the MCP function passed on the caller address");
  assertEquals(tables.grills[2].caller_hash, await callerHash(OFFICE), "and the second caller address");
});

Deno.test("a forwarded address without the forwarding secret is ignored", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "2" });
  const forged = (address: string, secret?: string) => ({
    "x-grill-caller-address": address,
    ...(secret ? { "x-grill-forward-secret": secret } : {}),
  });
  await createTimes(1, ask, forged("198.51.100.1"));
  await createTimes(1, ask, forged("198.51.100.2", "a-guess"));
  assertRefused(await create(ask, forged("198.51.100.3")), "limit of 2");
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, forged("198.51.100.4"));
  assertEquals(viaTool.data.error, "rate_limited", "the MCP function ignores it too");
  for (const address of ["198.51.100.1", "198.51.100.2"]) {
    const hash = await callerHash(address);
    assert(tables.grills.every((row) => row.caller_hash !== hash), `no row is counted for ${address}`);
  }
});

Deno.test("with no forwarder, no address header that a caller sends changes the count", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "3" });
  await createTimes(1, ask, { "x-forwarded-for": "198.51.100.1" });
  await createTimes(1, ask, { "x-real-ip": "198.51.100.2" });
  await createTimes(1, ask, { "cf-connecting-ip": "198.51.100.3" });
  const all = { "x-forwarded-for": "198.51.100.4, 198.51.100.5", "x-real-ip": "198.51.100.6", "cf-connecting-ip": "198.51.100.7" };
  assertRefused(await create(ask, all), "Callers with no API key reached their shared limit of 3 clarifications in one hour.");
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, all);
  assertEquals(viaTool.data.error, "rate_limited", "the MCP function reads none of them either");
  const shared = await callerHash(null);
  assert(tables.grills.every((row) => row.caller_hash === shared), "every row is in the one shared count");
  assertEquals((await create(ask, forwarded(HOME))).status, 201, "a caller that a forwarder vouches for is counted apart");
});

Deno.test("an IPv4 address counts alone, and an IPv6 address counts with its /64", async () => {
  assertEquals(addressBucket("203.0.113.5"), "203.0.113.5", "IPv4");
  assertEquals(addressBucket(" 203.0.113.5:44321 "), "203.0.113.5", "IPv4 with a port");
  assertEquals(addressBucket("::ffff:203.0.113.5"), "203.0.113.5", "IPv4 written as IPv6");
  assertEquals(addressBucket("::ffff:cb00:7105"), "203.0.113.5", "IPv4 written as IPv6 in hex");
  assertEquals(addressBucket("2001:db8:1:2:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64", "IPv6");
  assertEquals(addressBucket("2001:DB8:1:2::1"), "2001:db8:1:2::/64", "the same /64");
  assertEquals(addressBucket("[2001:db8:1:2::1]:443"), "2001:db8:1:2::/64", "IPv6 with a port");
  assertEquals(addressBucket("2001:db8:1:3::1"), "2001:db8:1:3::/64", "another /64");
  assertEquals(addressBucket("::1"), "0:0:0:0::/64", "loopback");
  for (const bad of [null, "", "unknown", "999.1.1.1", "1.2.3", "2001:db8::1::2", "g::1", "1:2:3:4:5:6:7:8:9"]) {
    assertEquals(addressBucket(bad), "unknown", `no address in ${JSON.stringify(bad)}`);
  }

  setup({ CREATE_LIMIT_ANONYMOUS: "1" });
  await createTimes(1, ask, forwarded("2001:db8:1:2::1"));
  assertRefused(await create(ask, forwarded("2001:db8:1:2:ffff::9")), "limit of 1");
  assertEquals((await create(ask, forwarded("2001:db8:1:3::1"))).status, 201, "another /64 is not affected");
});

Deno.test("the stored hash is not the address, and it changes with the UTC day and with the secret", async () => {
  // The clock stands still at a date that is not today. Every hash below is made for that date,
  // so only the address, the day and the secret can make two hashes differ.
  const NOON = "2031-03-04T12:00:00Z";
  const day = new Date(NOON);
  setup();
  await atTime(NOON, () => createTimes(1, ask, forwarded(HOME)));
  const stored = String(tables.grills[0].caller_hash);
  assert(/^[0-9a-f]{64}$/.test(stored), `the stored value is a hash: ${stored}`);
  assert(!JSON.stringify(tables.grills[0]).includes(HOME), "the row does not hold the address");
  assertEquals(stored, await callerHash(HOME, day), "the create stores the hash of the day on the clock");
  assert(stored !== await callerHash(HOME), "the hash of today is another value");
  assert(stored !== await callerHash(OFFICE, day), "another address gives another hash");

  assertEquals(await callerHash(HOME, new Date("2031-03-04T00:00:00Z")), stored, "the start of that UTC day");
  assertEquals(await callerHash(HOME, new Date("2031-03-04T23:59:59Z")), stored, "the end of that UTC day");
  assert(await callerHash(HOME, new Date("2031-03-05T00:00:00Z")) !== stored, "the next UTC day");

  // Same address, same day, another secret: in the helper and in a real create.
  try {
    Deno.env.set("CALLER_HASH_SECRET", "another-secret");
    const other = await callerHash(HOME, day);
    assert(/^[0-9a-f]{64}$/.test(other) && other !== stored, "another secret gives another hash");
    await atTime(NOON, () => createTimes(1, ask, forwarded(HOME)));
    assertEquals(tables.grills[1].caller_hash, other, "a create with another secret stores the other hash");
  } finally {
    Deno.env.set("CALLER_HASH_SECRET", "test-caller-hash-secret");
  }
});

Deno.test("an account is counted on its own, with a key and with a signed-in session", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "1", CREATE_LIMIT_ACCOUNT: "3" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  const session = { authorization: "Bearer " + addSession(ACCOUNT) };
  await createTimes(2, ask, { ...key, ...forwarded(HOME) });
  await createTimes(1, { ...ask, source: "app" }, { ...session, ...forwarded(OFFICE) });
  assertRefused(await create(ask, key), "This account reached the limit of 3 clarifications in one hour");
  assertRefused(await create({ ...ask, source: "app" }, session), "This account reached the limit of 3");
  assert(tables.grills.every((row) => row.caller_hash == null), "no hash is stored for an account");
  const other = { authorization: "Bearer " + await addKey(OPERATOR) };
  assertEquals((await create(ask, other)).status, 201, "another account is not affected");
  assertEquals((await create(ask, forwarded(HOME))).status, 201, "a caller with no credential at that address is not affected");
});

Deno.test("an account reaches the lower limit for email, and a refused create sends no mail", async () => {
  setup({ CREATE_LIMIT_EMAIL: "2", RESEND_API_KEY: "test-mail-key" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  await createTimes(1, { ...ask, recipient_email: "one@example.com" }, key);
  await createTimes(1, { ...ask, recipient_email: "two@example.com" }, key);
  await settle();
  assertEquals(mailSent(), 2, "mail sent before the limit");
  const res = await create({ ...ask, recipient_email: "three@example.com" }, key);
  await settle();
  assertRefused(res, "limit of 2 clarifications sent by email in one hour");
  assert(String(res.json.detail).endsWith(", or share the link yourself."), `detail: ${res.json.detail}`);
  assertEquals(mailSent(), 2, "mail sent after the refused create");
  assertEquals(tables.grills.length, 2, "clarifications created");
  assertEquals((await create(ask, key)).status, 201, "a create that sends no mail is still allowed");
  assertEquals(tables.grills.map((row) => row.emailed ?? null), [true, true, null], "the marker is set only for mail");
});

Deno.test("a refused create calls no webhook, sends no mail and makes no paid model call, by HTTP and by MCP", async () => {
  setup({
    CREATE_LIMIT_ACCOUNT: "1",
    RESEND_API_KEY: "test-mail-key",
    AI_GATEWAY_API_KEY: "test-model-key",
    WEBHOOK_GROK: "https://capture.example.com/hook",
    LEGACY_WEBHOOK_USER_IDS: OPERATOR,
  });
  const key = { authorization: "Bearer " + await addKey(OPERATOR) };
  // No options, so an allowed create asks the paid model for them. It also calls the webhook and sends mail.
  const full = { asker: "Test agent", question: "Which size?", recipient: "grok", recipient_email: "one@example.com" };
  const allowed = await create(full, key);
  await settle();
  assertEquals(allowed.status, 201, "status of the allowed create");
  const hosts = () => outbound.map((request) => new URL(request.url).host).sort();
  const before = hosts();
  assert(before.includes("capture.example.com") && before.includes("api.resend.com"), `side effects of the allowed create: ${before}`);
  assert(before.length === 3, `the allowed create also made one model call: ${before}`);

  assertRefused(await create(full, key), "limit of 1");
  const viaTool = await tool("ask_for_clarification", { question: full.question, recipient: "grok", recipient_email: "one@example.com" }, key);
  assertEquals(viaTool.data.error, "rate_limited", "the MCP create is refused");
  await settle();
  assertEquals(hosts(), before, "requests that left the service after the refused creates");
  assertEquals(tables.grills.length, 1, "clarifications created");

  // The same holds for a caller with no credential.
  setup({ CREATE_LIMIT_ANONYMOUS: "0", WEBHOOK_GROK: "https://capture.example.com/hook" });
  assertRefused(await create({ ...ask, recipient: "grok" }), "limit of 0");
  const refused = await tool("ask_for_clarification", { question: ask.question, recipient: "grok" });
  assertEquals(refused.data.error, "rate_limited", "the MCP create with no credential is refused");
  await settle();
  assertEquals(outbound.length, 0, "requests that left the service");
  assertEquals(tables.grills.length, 0, "clarifications created");
});

Deno.test("a create that sends no mail sets no marker", async () => {
  setup({ CREATE_LIMIT_EMAIL: "1" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  await createTimes(3, { ...ask, recipient_email: "one@example.com" }, key);
  await settle();
  assertEquals(mailSent(), 0, "mail sent with no mail provider key");
  assert(tables.grills.every((row) => row.emailed == null), "no marker");
});

Deno.test("no reply and no webhook payload carries the hash or the marker", async () => {
  setup({ RESEND_API_KEY: "test-mail-key", WEBHOOK_GROK: "https://capture.example.com/hook", LEGACY_WEBHOOK_USER_IDS: OPERATOR });
  const hidden = (label: string, value: unknown) => {
    const text = JSON.stringify(value);
    for (const word of ["caller_hash", "emailed"]) assert(!text.includes(word), `${label} does not carry ${word}`);
  };
  const plain = await create(ask, forwarded(HOME));
  assert(tables.grills[0].caller_hash, "the row holds the hash");
  hidden("the create reply", plain.json);
  assert(!JSON.stringify(plain.json).includes(String(tables.grills[0].caller_hash)), "the create reply does not carry the hash value");
  const status = await call(`status?id=${plain.json.request_id}&r=${plain.json.read_token}`);
  hidden("the status reply", await status.json());
  hidden("the MCP result", (await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME))).data);

  const key = { authorization: "Bearer " + await addKey(OPERATOR) };
  const sent = await create({ ...ask, recipient: "grok", recipient_email: "one@example.com" }, key);
  await settle();
  assertEquals(sent.json.webhook_source, "secret", "webhook_source");
  assertEquals(tables.grills[2].emailed, true, "the row holds the marker");
  hidden("the create reply of an account", sent.json);
  const owner = await call(`status?id=${sent.json.request_id}`, { headers: key });
  hidden("the status reply to the owner", await owner.json());
  assert(outbound.length >= 2, "the webhook and the mail went out");
  for (const request of outbound) hidden(`the request to ${new URL(request.url).host}`, request.body);
});

Deno.test("with no CALLER_HASH_SECRET, a create returns an error that names the secret", async () => {
  setup();
  Deno.env.delete("CALLER_HASH_SECRET");
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  for (const headers of [forwarded(HOME), key]) {
    const res = await create(ask, headers);
    assertEquals(res.status, 500, "status");
    assertEquals(res.json.error, "server_misconfigured", "error");
    assert(String(res.json.detail).includes("CALLER_HASH_SECRET"), `detail names the secret: ${res.json.detail}`);
  }
  assertEquals(tables.grills.length, 0, "clarifications created");
  Deno.env.set("CALLER_HASH_SECRET", "test-caller-hash-secret");
});
