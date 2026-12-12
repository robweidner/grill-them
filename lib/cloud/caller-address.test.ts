// Run: node --import ./lib/core/adapters/ts-resolve.mjs --test lib/cloud/caller-address.test.ts
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import {
  ADDRESS_HEADER,
  SIGNATURE_HEADER,
  setForwardHeaders,
  signAddress,
  trustedAddressHeader,
} from "./caller-address";

const SECRET = "test-forward-secret";
// The time on the clock for every request below, in milliseconds and in whole seconds.
const NOW = 1900000000999;
const TIME = 1900000000;
// The signature that the functions expect, made here with another HMAC code than the app uses.
const expected = (address: string, secret = SECRET) =>
  `${TIME}.${createHmac("sha256", secret).update(`${TIME}.${address}`).digest("hex")}`;
// What a caller can send to pick its own address or to pose as a forwarder.
const forged = {
  "x-forwarded-for": "198.51.100.1",
  "x-real-ip": "198.51.100.2",
  "cf-connecting-ip": "198.51.100.3",
  [ADDRESS_HEADER]: "198.51.100.4",
  [SIGNATURE_HEADER]: `${TIME}.${"0".repeat(64)}`,
  "x-grill-forward-secret": "a-guess",
};
async function forward(sent: Record<string, string>, env: Parameters<typeof setForwardHeaders>[1]) {
  const headers = new Headers(sent);
  await setForwardHeaders(headers, env, NOW);
  return { address: headers.get(ADDRESS_HEADER), signature: headers.get(SIGNATURE_HEADER) };
}

describe("the caller address that the web app passes on", () => {
  it("on Vercel, is the address that Vercel set, with a signature for that address", async () => {
    const env = { VERCEL: "1", FORWARD_SECRET: SECRET };
    assert.equal(trustedAddressHeader(env), "x-vercel-forwarded-for");
    assert.deepEqual(await forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, env), {
      address: "203.0.113.5",
      signature: expected("203.0.113.5"),
    });
  });

  it("on Vercel, ignores a header that the operator named for another host", async () => {
    const env = { VERCEL: "1", FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: "x-real-ip" };
    assert.deepEqual(await forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, env), {
      address: "203.0.113.5",
      signature: expected("203.0.113.5"),
    });
  });

  it("on another host, is the header that the operator named", async () => {
    const env = { FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: " X-Real-IP " };
    assert.equal(trustedAddressHeader(env), "x-real-ip");
    assert.deepEqual(await forward({ ...forged, "x-vercel-forwarded-for": "198.51.100.9" }, env), {
      address: "198.51.100.2",
      signature: expected("198.51.100.2"),
    });
  });

  it("on another host with no header named, is nothing, and what the caller sent is removed", async () => {
    const env = { FORWARD_SECRET: SECRET };
    assert.equal(trustedAddressHeader(env), null);
    assert.deepEqual(await forward({ ...forged, "x-vercel-forwarded-for": "198.51.100.9" }, env), {
      address: null,
      signature: null,
    });
    assert.deepEqual(
      await forward(forged, { VERCEL: "0", FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: "" }),
      { address: null, signature: null },
    );
  });

  it("is nothing when the trusted header is absent or the forwarding secret is not set", async () => {
    assert.deepEqual(await forward(forged, { VERCEL: "1", FORWARD_SECRET: SECRET }), {
      address: null,
      signature: null,
    });
    assert.deepEqual(await forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, { VERCEL: "1" }), {
      address: null,
      signature: null,
    });
  });

  it("never sends the forwarding secret", async () => {
    const headers = new Headers({ "x-vercel-forwarded-for": "203.0.113.5" });
    await setForwardHeaders(headers, { VERCEL: "1", FORWARD_SECRET: SECRET }, NOW);
    for (const [name, value] of headers) assert.ok(!value.includes(SECRET), `${name} holds the secret`);
  });

  it("signs the address and the time, so a signature fits no other address, time or secret", async () => {
    const signature = await signAddress(SECRET, "203.0.113.5", TIME);
    // The same known answer is in supabase/functions/tests/create-limits.test.ts.
    assert.equal(signature, "1900000000.ad65112ee3bfca946e9b79fb8b90e2e3b59aba6304005a6f1e73516803467075");
    assert.notEqual(await signAddress(SECRET, "203.0.113.6", TIME), signature);
    assert.notEqual((await signAddress(SECRET, "203.0.113.5", TIME + 1)).split(".")[1], signature.split(".")[1]);
    assert.notEqual(await signAddress("another-secret", "203.0.113.5", TIME), signature);
  });
});
