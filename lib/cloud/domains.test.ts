// node --import ./lib/core/adapters/ts-resolve.mjs --test lib/cloud/domains.test.ts
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { CLARIFY_ORIGIN, clarifyRedirect, clarifyRedirectEnabled } from "./domains";

const ON = CLARIFY_ORIGIN;

// An unset value falls back to CLARIFY_REDIRECT_ORIGIN. Clear it before each test and put it back after,
// so the result never depends on the shell or CI environment.
const SAVED = process.env.CLARIFY_REDIRECT_ORIGIN;
beforeEach(() => { delete process.env.CLARIFY_REDIRECT_ORIGIN; });
afterEach(() => {
  if (SAVED === undefined) delete process.env.CLARIFY_REDIRECT_ORIGIN;
  else process.env.CLARIFY_REDIRECT_ORIGIN = SAVED;
});

describe("clarifyRedirect", () => {
  it("sends pleaseclarify.com and www.pleaseclarify.com to the fixed origin with the same query", () => {
    for (const host of ["pleaseclarify.com", "www.pleaseclarify.com", "PleaseClarify.com"]) {
      assert.equal(clarifyRedirect(host, "?utm=x")?.href, "https://pleaseclarify.com/?utm=x");
      assert.equal(clarifyRedirect(host, "")?.href, "https://pleaseclarify.com/");
    }
  });

  it("keeps grillthem.app on the page while the switch is off", () => {
    for (const value of [undefined, "", "1", "true"]) {
      assert.equal(clarifyRedirect("grillthem.app", "?a=1", value), null);
      assert.equal(clarifyRedirect("www.grillthem.app", "", value), null);
    }
  });

  it("reads the switch from CLARIFY_REDIRECT_ORIGIN when no value is passed", () => {
    assert.equal(clarifyRedirect("grillthem.app", ""), null);
    process.env.CLARIFY_REDIRECT_ORIGIN = ON;
    assert.equal(clarifyRedirect("grillthem.app", "")?.href, "https://pleaseclarify.com/");
    assert.equal(clarifyRedirectEnabled(), true);
  });

  it("sends grillthem.app to the fixed origin when the switch is on", () => {
    assert.equal(clarifyRedirect("grillthem.app", "?a=1", ON)?.href, "https://pleaseclarify.com/?a=1");
    assert.equal(clarifyRedirect("www.grillthem.app", "", `${ON}/`)?.href, "https://pleaseclarify.com/");
  });

  it("never redirects a forged, look-alike, ported or preview host, with the switch on or off", () => {
    const hosts = [
      "pleaseclarify.com.evil.example", "evil-pleaseclarify.com", "evilpleaseclarify.com", "a.pleaseclarify.com",
      "pleaseclarify.net", "pleaseclarify.com:8443", "pleaseclarify.com:443", "pleaseclarify.com.",
      "grillthem.app.evil.example", "evil-grillthem.app", "grillthem.app:8443", "grill-them-git-x.vercel.app",
      "localhost:3000", "127.0.0.1", "", null, undefined,
    ];
    for (const host of hosts) for (const value of [undefined, ON]) {
      assert.equal(clarifyRedirect(host, "?a=1", value), null, `${host} with switch ${value}`);
    }
  });

  it("only ever names the fixed https host, whatever the query holds", () => {
    for (const search of ["?next=//evil.example", "?@evil.example", "?a=1#frag", "?x=http://evil.example/"]) {
      const url = clarifyRedirect("pleaseclarify.com", search);
      assert.equal(url?.origin, "https://pleaseclarify.com");
      assert.equal(url?.pathname, "/");
    }
  });
});

describe("clarifyRedirectEnabled", () => {
  it("turns on only for the exact https Please Clarify origin", () => {
    assert.equal(clarifyRedirectEnabled(ON), true);
    assert.equal(clarifyRedirectEnabled(`${ON}/`), true);
    for (const value of [
      undefined, "", "http://pleaseclarify.com", "https://pleaseclarify.com:8443", "https://www.pleaseclarify.com",
      "https://pleaseclarify.com.evil.example", "https://evil-pleaseclarify.com", "https://pleaseclarify.com/x",
      "https://pleaseclarify.com/?a=1", "https://user@pleaseclarify.com", " https://pleaseclarify.com",
    ]) assert.equal(clarifyRedirectEnabled(value), false, String(value));
  });
});
