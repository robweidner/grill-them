// The hourly limits on creation, and what they must not touch.
import {
  addKey,
  addSession,
  assert,
  assertEquals,
  call,
  create,
  FORWARD_SECRET,
  forwarded,
  outbound,
  reservations,
  reset,
  settle,
  shared,
  sign,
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
  "FORWARD_SECRET_PREVIOUS",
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

// The buckets that hold a reservation, one entry for each row.
const buckets = () => tables.create_reservations.map((row) => String(row.bucket));
const addressBucketOf = async (address: string | null) => "address:" + await callerHash(address);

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
  tables.create_reservations[0].created_at = new Date(Date.now() - 50 * 60000).toISOString();
  const res = await create(ask, forwarded(HOME));
  assertRefused(res, "limit of 2");
  const seconds = Number(res.json.retry_after_seconds);
  assert(seconds > 590 && seconds <= 600, `about ten minutes remain: ${seconds}`);
  assert(String(res.json.detail).includes("Try again in 10 minutes"), `detail: ${res.json.detail}`);
  tables.create_reservations[0].created_at = new Date(Date.now() - 61 * 60000).toISOString();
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
  assertEquals(buckets()[0], await addressBucketOf(HOME), "the MCP function passed on the caller address");
  assertEquals(buckets()[2], await addressBucketOf(OFFICE), "and the second caller address");
});

Deno.test("a forwarded address without a good signature is ignored", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "7" });
  const now = Math.floor(Date.now() / 1000);
  const forged = (address: string, signature?: string) => ({
    "x-grill-caller-address": address,
    ...(signature ? { "x-grill-forward-signature": signature } : {}),
  });
  // Each of these callers names its own address. None has a signature that the function accepts.
  const attempts: [string, Record<string, string>][] = [
    ["no signature", forged("198.51.100.1")],
    ["a guess", forged("198.51.100.2", `${now}.${"0".repeat(64)}`)],
    ["the secret itself in place of a signature", forged("198.51.100.3", "test-forward-secret")],
    ["a signature made with another secret", forged("198.51.100.4", sign("198.51.100.4", "another-secret"))],
    ["a good signature of another address", forged("198.51.100.5", sign(HOME))],
    ["a good signature that is too old", forged("198.51.100.6", sign("198.51.100.6", undefined, now - 61))],
    ["a good signature from the future", forged("198.51.100.7", sign("198.51.100.7", undefined, now + 61))],
  ];
  for (const [label, headers] of attempts) {
    assertEquals((await create(ask, headers)).status, 201, `status of the create with ${label}`);
  }
  assertRefused(await create(ask, forged("198.51.100.8")), "shared limit of 7");
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, forged("198.51.100.9"));
  assertEquals(viaTool.data.error, "rate_limited", "the MCP function ignores it too");
  const shared = await addressBucketOf(null);
  assert(buckets().every((bucket) => bucket === shared), "every create is in the one shared count");
});

Deno.test("a signature is good for one minute, and for one address", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "5" });
  const now = Math.floor(Date.now() / 1000);
  const signed = (time: number) => ({
    "x-grill-caller-address": HOME,
    "x-grill-forward-signature": sign(HOME, undefined, time),
  });
  await createTimes(1, ask, signed(now - 50));
  await createTimes(1, ask, signed(now + 50));
  assertEquals(buckets(), Array(2).fill(await addressBucketOf(HOME)), "both creates count for the address");
  // The same known answer is in lib/cloud/caller-address.test.ts, so the web app and the functions sign alike.
  assertEquals(
    sign("203.0.113.5", "test-forward-secret", 1900000000),
    "1900000000.ad65112ee3bfca946e9b79fb8b90e2e3b59aba6304005a6f1e73516803467075",
    "the signature of a known address at a known time",
  );
});

Deno.test("while the forwarding secret changes, the function accepts the old value and the new one", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "5", FORWARD_SECRET_PREVIOUS: "the-old-secret" });
  const signedWith = (secret: string) => ({
    "x-grill-caller-address": HOME,
    "x-grill-forward-signature": sign(HOME, secret),
  });
  await createTimes(1, ask, signedWith("the-old-secret"));
  await createTimes(1, ask, signedWith("test-forward-secret"));
  // The mcp function signs again with the new value, also when the caller came in with the old one.
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, signedWith("the-old-secret"));
  assertEquals(viaTool.isError, false, "the MCP create is allowed");
  assertEquals(buckets(), Array(3).fill(await addressBucketOf(HOME)), "all three creates count for the address");
  Deno.env.delete("FORWARD_SECRET_PREVIOUS");
  await createTimes(1, ask, signedWith("the-old-secret"));
  assertEquals(buckets()[3], await addressBucketOf(null), "the old value is ignored after the change");
});

Deno.test("with FORWARD_SECRET missing or empty, the old value alone vouches for no address", async () => {
  const signedWithOld = () => ({
    "x-grill-caller-address": HOME,
    "x-grill-forward-signature": sign(HOME, "the-old-secret"),
  });
  const states: [string, string | null][] = [["missing", null], ["empty", ""]];
  for (const [label, current] of states) {
    setup({ CREATE_LIMIT_ANONYMOUS: "5", FORWARD_SECRET_PREVIOUS: "the-old-secret" });
    if (current === null) Deno.env.delete("FORWARD_SECRET");
    else Deno.env.set("FORWARD_SECRET", current);
    try {
      await createTimes(1, ask, signedWithOld());
      const viaTool = await tool("ask_for_clarification", { question: ask.question }, signedWithOld());
      assertEquals(viaTool.isError, false, `the MCP create is allowed with FORWARD_SECRET ${label}`);
      assertEquals(
        buckets(),
        Array(2).fill(await addressBucketOf(null)),
        `with FORWARD_SECRET ${label}, both creates are in the one shared count`,
      );
    } finally {
      Deno.env.set("FORWARD_SECRET", FORWARD_SECRET);
    }
  }
  // The control: with FORWARD_SECRET back, the same headers count for the address.
  setup({ CREATE_LIMIT_ANONYMOUS: "5", FORWARD_SECRET_PREVIOUS: "the-old-secret" });
  await createTimes(1, ask, signedWithOld());
  assertEquals(buckets(), [await addressBucketOf(HOME)], "with FORWARD_SECRET set, the old value still counts");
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
  const shared = await addressBucketOf(null);
  assert(buckets().every((bucket) => bucket === shared), "every create is in the one shared count");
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

Deno.test("the stored hash is not the address, and it changes with the secret", async () => {
  setup();
  await createTimes(1, ask, forwarded(HOME));
  const [stored] = buckets();
  assert(/^address:[0-9a-f]{64}$/.test(stored), `the stored value is a hash: ${stored}`);
  assertEquals(stored, await addressBucketOf(HOME), "the create stores the hash of the address");
  assert(stored !== await addressBucketOf(OFFICE), "another address gives another hash");
  assert(!JSON.stringify(tables).includes(HOME), "no table holds the address");
  assert(!JSON.stringify(tables.grills).includes(stored.slice(8)), "the clarification does not hold the hash");

  // Same address, another secret: in the helper and in a real create.
  try {
    Deno.env.set("CALLER_HASH_SECRET", "another-secret");
    const other = await addressBucketOf(HOME);
    assert(/^address:[0-9a-f]{64}$/.test(other) && other !== stored, "another secret gives another hash");
    await createTimes(1, ask, forwarded(HOME));
    assertEquals(buckets()[1], other, "a create with another secret stores the other hash");
  } finally {
    Deno.env.set("CALLER_HASH_SECRET", "test-caller-hash-secret");
  }
});

Deno.test("the count of a caller with no credential holds across midnight UTC", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "1" });
  await atTime("2031-03-04T23:50:00Z", () => createTimes(1, ask, forwarded(HOME)));
  const res = await atTime("2031-03-05T00:10:00Z", () => create(ask, forwarded(HOME)));
  assertRefused(res, "limit of 1");
  assertEquals(res.json.retry_after_seconds, 2400, "forty minutes remain, twenty minutes after the first create");
  const last = await atTime("2031-03-05T00:49:59Z", () => create(ask, forwarded(HOME)));
  assertEquals(last.json.retry_after_seconds, 1, "one second remains at the end of the hour");
  const next = await atTime("2031-03-05T00:50:00Z", () => create(ask, forwarded(HOME)));
  assertEquals(next.status, 201, "status one hour after the first create");
  assertEquals(buckets()[0], buckets()[1], "both days give the same hash");
});

Deno.test("creates at the same moment cannot pass a limit together, by HTTP and by an MCP batch", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "3" });
  const results = await Promise.all(Array.from({ length: 10 }, () => create(ask, forwarded(HOME))));
  assertEquals(results.filter((res) => res.status === 201).length, 3, "creates allowed of 10 at the same moment");
  assertEquals(results.filter((res) => res.status === 429).length, 7, "creates refused");
  assertEquals(tables.grills.length, 3, "clarifications created");

  // One MCP request with six create calls. The mcp function runs them at the same moment.
  setup({ CREATE_LIMIT_ANONYMOUS: "2" });
  const batch = Array.from({ length: 6 }, (_, id) => ({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name: "ask_for_clarification", arguments: { question: ask.question } },
  }));
  const res = await call("mcp", {
    method: "POST",
    headers: { "content-type": "application/json", ...forwarded(HOME) },
    body: JSON.stringify(batch),
  });
  const answers = (await res.json()).map((answer: { result: { isError: boolean } }) => answer.result.isError);
  assertEquals(answers.filter((isError: boolean) => !isError).length, 2, "creates allowed in the batch of 6");
  assertEquals(tables.grills.length, 2, "clarifications created by the batch");
});

Deno.test("creates of one account at the same moment cannot pass the account limit or the email limit", async () => {
  setup({ CREATE_LIMIT_ACCOUNT: "4", CREATE_LIMIT_EMAIL: "2", RESEND_API_KEY: "test-mail-key", AI_GATEWAY_API_KEY: "test-model-key" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  // No options, so each allowed create waits for a paid model call between the count and the write.
  const noOptions = { asker: "Test agent", question: "Which size?" };
  const mail = await Promise.all(
    Array.from({ length: 6 }, (_, i) => create({ ...noOptions, recipient_email: `r${i}@example.com` }, key)),
  );
  await settle();
  assertEquals(mail.filter((res) => res.status === 201).length, 2, "creates with mail allowed of 6");
  assertEquals(mailSent(), 2, "mail sent");
  assertEquals(buckets().sort(), [`account:${ACCOUNT}`, `account:${ACCOUNT}`, `mail:${ACCOUNT}`, `mail:${ACCOUNT}`], "a refused create holds no place in the account count");
  const plain = await Promise.all(Array.from({ length: 6 }, () => create(noOptions, key)));
  assertEquals(plain.filter((res) => res.status === 201).length, 2, "creates with no mail allowed of 6, after the 2 with mail");
  assertEquals(tables.grills.length, 4, "clarifications created");
  const modelCalls = outbound.filter((request) => !request.url.startsWith("https://api.resend.com/")).length;
  assertEquals(modelCalls, 4, "paid model calls, one for each allowed create");
});

Deno.test("the demo has one number for all callers, and a full demo does not stop other creates", async () => {
  setup();
  for (let i = 0; i < 60; i++) {
    const res = await create({ source: "try_it" }, forwarded(`198.51.100.${i}`));
    assertEquals(res.status, 201, `status of demo create ${i + 1}`);
  }
  // The oldest demo create leaves the hour in ten minutes. The refusal gives that time.
  tables.create_reservations.find((row) => row.bucket === "demo")!.created_at = new Date(Date.now() - 50 * 60000)
    .toISOString();
  const full = await Promise.all(Array.from({ length: 3 }, (_, i) => create({ source: "try_it" }, forwarded(`203.0.113.${50 + i}`))));
  for (const res of full) {
    assertEquals(res.status, 429, "status of a demo create after 60 in one hour");
    assertEquals(res.json.error, "try_it_rate_limited", "error");
    const seconds = Number(res.json.retry_after_seconds);
    assert(Number.isInteger(seconds) && seconds > 590 && seconds <= 600, `retry_after_seconds: ${res.json.retry_after_seconds}`);
    assertEquals(res.headers.get("retry-after"), String(seconds), "Retry-After header");
  }
  assertEquals(tables.grills.length, 60, "clarifications created");
  assertEquals(buckets().filter((bucket) => bucket === "demo").length, 60, "places held in the demo count");
  assert(!buckets().includes(await addressBucketOf("203.0.113.50")), "a refused demo create holds no place for its address");
  assertEquals((await create(ask, forwarded("203.0.113.50"))).status, 201, "a create that is not the demo is still allowed");
});

Deno.test("when the database cannot reserve, the create fails and nothing leaves the service", async () => {
  setup({ RESEND_API_KEY: "test-mail-key", AI_GATEWAY_API_KEY: "test-model-key" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  reservations.status = 500;
  for (const headers of [forwarded(HOME), key]) {
    const res = await create({ asker: "Test agent", question: "Which size?", ...(headers === key ? { recipient_email: "one@example.com" } : {}) }, headers);
    assertEquals(res.status, 500, "status");
    assertEquals(res.json.error, "db_error", "error");
  }
  const viaTool = await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME));
  assertEquals(viaTool.isError, true, "the MCP create fails too");
  await settle();
  assertEquals(tables.grills.length, 0, "clarifications created");
  assertEquals(outbound.length, 0, "requests that left the service");
});

Deno.test("an account is counted on its own, with a key and with a signed-in session", async () => {
  setup({ CREATE_LIMIT_ANONYMOUS: "1", CREATE_LIMIT_ACCOUNT: "3" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  const session = { authorization: "Bearer " + addSession(ACCOUNT) };
  await createTimes(2, ask, { ...key, ...forwarded(HOME) });
  await createTimes(1, { ...ask, source: "app" }, { ...session, ...forwarded(OFFICE) });
  assertRefused(await create(ask, key), "This account reached the limit of 3 clarifications in one hour");
  assertRefused(await create({ ...ask, source: "app" }, session), "This account reached the limit of 3");
  assert(buckets().every((bucket) => bucket === "account:" + ACCOUNT), "an account is counted by its id, with no hash");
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
  assertEquals(buckets().filter((bucket) => bucket === "mail:" + ACCOUNT).length, 2, "only the two creates with mail are in the email count");
  assertEquals(buckets().filter((bucket) => bucket === "account:" + ACCOUNT).length, 3, "all three are in the account count");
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

Deno.test("a create that sends no mail is not in the email count", async () => {
  setup({ CREATE_LIMIT_EMAIL: "1" });
  const key = { authorization: "Bearer " + await addKey(ACCOUNT) };
  await createTimes(3, { ...ask, recipient_email: "one@example.com" }, key);
  await settle();
  assertEquals(mailSent(), 0, "mail sent with no mail provider key");
  assert(buckets().every((bucket) => bucket === "account:" + ACCOUNT), "no place is held in the email count");
});

Deno.test("no reply, no webhook payload and no clarification carries the hash or a bucket", async () => {
  setup({ RESEND_API_KEY: "test-mail-key", WEBHOOK_GROK: "https://capture.example.com/hook", LEGACY_WEBHOOK_USER_IDS: OPERATOR });
  const hash = await callerHash(HOME);
  const hidden = (label: string, value: unknown) => {
    const text = typeof value === "string" ? value : JSON.stringify(value);
    for (const word of [hash, "address:", "account:", "mail:", "create_reservations"]) {
      assert(!text.includes(word), `${label} does not carry ${word}`);
    }
  };
  const plain = await create(ask, forwarded(HOME));
  assertEquals(buckets(), ["address:" + hash], "the database holds the hash");
  hidden("the create reply", plain.json);
  const status = await call(`status?id=${plain.json.request_id}&r=${plain.json.read_token}`);
  hidden("the status reply", await status.json());
  hidden("the MCP result", (await tool("ask_for_clarification", { question: ask.question }, forwarded(HOME))).data);

  const key = { authorization: "Bearer " + await addKey(OPERATOR) };
  const sent = await create({ ...ask, recipient: "grok", recipient_email: "one@example.com" }, key);
  await settle();
  assertEquals(sent.json.webhook_source, "secret", "webhook_source");
  assert(buckets().includes("mail:" + OPERATOR), "the database holds the place in the email count");
  hidden("the create reply of an account", sent.json);
  const owner = await call(`status?id=${sent.json.request_id}`, { headers: key });
  hidden("the status reply to the owner", await owner.json());
  assert(outbound.length >= 2, "the webhook and the mail went out");
  for (const request of outbound) hidden(`the request to ${new URL(request.url).host}`, request.body);
  hidden("the clarifications table", tables.grills);
});

Deno.test("a configured number that the database cannot take is ignored, and the default holds", async () => {
  // The database function takes PostgreSQL integers. The stand-in refuses a larger number, as the database does.
  for (const value of ["2147483648", "9007199254740993", "1e12", "-1", "2.5", "many"]) {
    setup({ CREATE_LIMIT_ANONYMOUS: value });
    await createTimes(30, ask, forwarded(HOME));
    assertRefused(await create(ask, forwarded(HOME)), "limit of 30 clarifications");
  }
  setup({ CREATE_LIMIT_ANONYMOUS: "2147483647" });
  await createTimes(31, ask, forwarded(HOME));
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
