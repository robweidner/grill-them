// Run: node --import ./lib/core/adapters/ts-resolve.mjs --test lib/cloud/caller-address.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ADDRESS_HEADER, SECRET_HEADER, setForwardHeaders, trustedAddressHeader } from "./caller-address";

const SECRET = "test-forward-secret";
// What a caller can send to pick its own address or to pose as a forwarder.
const forged = {
  "x-forwarded-for": "198.51.100.1",
  "x-real-ip": "198.51.100.2",
  "cf-connecting-ip": "198.51.100.3",
  [ADDRESS_HEADER]: "198.51.100.4",
  [SECRET_HEADER]: "a-guess",
};
function forward(sent: Record<string, string>, env: Parameters<typeof setForwardHeaders>[1]) {
  const headers = new Headers(sent);
  setForwardHeaders(headers, env);
  return { address: headers.get(ADDRESS_HEADER), secret: headers.get(SECRET_HEADER) };
}

describe("the caller address that the web app passes on", () => {
  it("on Vercel, is the address that Vercel set", () => {
    const env = { VERCEL: "1", FORWARD_SECRET: SECRET };
    assert.equal(trustedAddressHeader(env), "x-vercel-forwarded-for");
    assert.deepEqual(forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, env), {
      address: "203.0.113.5",
      secret: SECRET,
    });
  });

  it("on Vercel, ignores a header that the operator named for another host", () => {
    const env = { VERCEL: "1", FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: "x-real-ip" };
    assert.deepEqual(forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, env), {
      address: "203.0.113.5",
      secret: SECRET,
    });
  });

  it("on another host, is the header that the operator named", () => {
    const env = { FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: " X-Real-IP " };
    assert.equal(trustedAddressHeader(env), "x-real-ip");
    assert.deepEqual(forward({ ...forged, "x-vercel-forwarded-for": "198.51.100.9" }, env), {
      address: "198.51.100.2",
      secret: SECRET,
    });
  });

  it("on another host with no header named, is nothing, and what the caller sent is removed", () => {
    const env = { FORWARD_SECRET: SECRET };
    assert.equal(trustedAddressHeader(env), null);
    assert.deepEqual(forward({ ...forged, "x-vercel-forwarded-for": "198.51.100.9" }, env), {
      address: null,
      secret: null,
    });
    assert.deepEqual(forward(forged, { VERCEL: "0", FORWARD_SECRET: SECRET, CALLER_ADDRESS_HEADER: "" }), {
      address: null,
      secret: null,
    });
  });

  it("is nothing when the trusted header is absent or the forwarding secret is not set", () => {
    assert.deepEqual(forward(forged, { VERCEL: "1", FORWARD_SECRET: SECRET }), { address: null, secret: null });
    assert.deepEqual(forward({ ...forged, "x-vercel-forwarded-for": "203.0.113.5" }, { VERCEL: "1" }), {
      address: null,
      secret: null,
    });
  });
});
