// Run: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answerBrand, hasYourAnswer, senderLine, senderName, thankYou } from "@/lib/clarify/answer";
import {
  SAMPLES, SAMPLE_COOKIE, assignSample, clientWorkSampleId, nextSampleId, readSampleCookie, sampleCookie, sampleMeta,
} from "@/lib/clarify/samples";
import { createElement } from "react";
import type { QuestionSpec } from "@/lib/core/types";
import { isAnswered, toEntry, toSettled, type Draft } from "@/components/clarify/QuestionForm";
import { renderToStaticMarkup } from "react-dom/server";
import ClarifyLanding, { landingSamples } from "@/components/ClarifyLanding";
import raw from "@/lib/clarify/samples.json";

describe("brand of a real answer link", () => {
  it("uses the brand the Clarification was created under", () => {
    assert.equal(answerBrand("please-clarify", "grill-them"), "please-clarify");
    assert.equal(answerBrand("grill-them", "please-clarify"), "grill-them");
  });
  it("falls back to the host when the record gives no brand", () => {
    assert.equal(answerBrand(undefined, "please-clarify"), "please-clarify");
    assert.equal(answerBrand(undefined, "grill-them"), "grill-them");
    assert.equal(answerBrand("something-else", "grill-them"), "grill-them");
    assert.equal(answerBrand(null, "please-clarify"), "please-clarify");
  });
});

describe("sender line", () => {
  it("names the sender and their role when the data has both", () => {
    assert.equal(senderLine("Maya", "your architect"), "From Maya, your architect");
    assert.equal(senderLine("Maya", "architect"), "From Maya, your architect");
  });
  it("names only the sender when there is no role", () => {
    assert.equal(senderLine("Maya"), "From Maya");
    assert.equal(senderLine("Maya", "  "), "From Maya");
  });
  it("says only that the question is for them when there is no name", () => {
    assert.equal(senderLine(""), "A question for you");
    assert.equal(senderLine(null, "your architect"), "A question for you");
  });
  it("counts several questions", () => {
    assert.equal(senderLine("Maya", "your architect", 3), "3 questions from Maya, your architect");
    assert.equal(senderLine("Maya", null, 2), "2 questions from Maya");
    assert.equal(senderLine("", null, 2), "2 questions for you");
  });
  it("shows the person, not their agent, and never the word AI", () => {
    assert.equal(senderName("Rob's AI"), "Rob");
    assert.equal(senderName("Rob’s assistant"), "Rob");
    assert.equal(senderName("MCP agent"), "");
    assert.equal(senderName("AI"), "");
    assert.equal(senderName("  "), "");
    assert.equal(senderName(undefined), "");
    assert.equal(senderName("maya.lopez@example.com"), "Maya");
    assert.equal(senderName("Maya Lopez"), "Maya Lopez");
    for (const asker of ["Rob's AI", "AI", "MCP agent", "An AI"]) assert.doesNotMatch(senderLine(senderName(asker)), /\bAI\b|agent/i);
  });
  it("words the Settled lines with and without names", () => {
    assert.equal(hasYourAnswer("Maya"), "Maya has your answer.");
    assert.equal(hasYourAnswer(""), "They have your answer.");
    assert.equal(thankYou("Dana"), "Thank you, Dana. You can close this page.");
    assert.equal(thankYou(""), "Thank you. You can close this page.");
  });
});

describe("samples", () => {
  it("come from the data file, with every settled answer among the options", () => {
    assert.deepEqual(SAMPLES.map((s) => s.id), ["counters", "permit", "extension", "workshop", "logo"]);
    assert.deepEqual(SAMPLES, raw.samples);
    for (const s of SAMPLES) assert.ok(s.options.includes(s.landingSettled), s.id);
  });

  it("give a new visitor one sample at random", () => {
    assert.equal(assignSample(undefined, () => 0), "counters");
    assert.equal(assignSample(undefined, () => 0.5), "extension");
    assert.equal(assignSample(undefined, () => 0.999999), "logo");
    assert.equal(assignSample("not-a-sample", () => 0.25), "permit");
    const seen = new Set(Array.from({ length: 200 }, () => assignSample(null)));
    assert.equal(seen.size, SAMPLES.length);
  });

  it("keep the visitor's sample on later visits", () => {
    for (const s of SAMPLES) {
      const cookie = sampleCookie(s.id, true);
      const value = readSampleCookie(`other=1; ${cookie.split(";")[0]}; more=2`);
      assert.equal(value, s.id);
      // A later visit with any random draw still gets the saved sample.
      assert.equal(assignSample(value, () => 0.999), s.id);
    }
  });

  it("store only the sample id, in a first-party cookie", () => {
    assert.equal(sampleCookie("logo", true), `${SAMPLE_COOKIE}=logo; Path=/; Max-Age=31536000; SameSite=Lax; Secure`);
    assert.equal(sampleCookie("logo", false), `${SAMPLE_COOKIE}=logo; Path=/; Max-Age=31536000; SameSite=Lax`);
    assert.equal(readSampleCookie(`${SAMPLE_COOKIE}=../../etc`), undefined);
    assert.equal(readSampleCookie(""), undefined);
  });

  it("show the next sample in order and wrap at the end", () => {
    assert.equal(nextSampleId("counters"), "permit");
    assert.equal(nextSampleId("workshop"), "logo");
    assert.equal(nextSampleId("logo"), "counters");
  });

  it("let a funnel event carry only known sample ids", () => {
    assert.deepEqual(sampleMeta({ sample: "logo", assigned: "permit", email: "x@example.com" }), { sample: "logo", assigned: "permit" });
    assert.deepEqual(sampleMeta({ sample: "<script>" }), {});
    assert.deepEqual(sampleMeta("logo"), {});
    assert.deepEqual(sampleMeta(null), {});
  });
});

describe("landing page cards", () => {
  it("show the visitor's sample at the top, settled on its landingSettled answer", () => {
    for (const s of SAMPLES) {
      const { hero } = landingSamples(s.id);
      assert.equal(hero.question, s.question);
      assert.equal(hero.from, `${s.from}, ${s.role}`);
      assert.equal(hero.options[hero.pick], s.landingSettled);
    }
  });

  it("show the permit sample under Client work, or counters when the visitor has permit", () => {
    assert.equal(clientWorkSampleId("permit"), "counters");
    assert.equal(landingSamples("permit").professionals[0].question, SAMPLES.find((s) => s.id === "counters")!.question);
    for (const id of ["counters", "extension", "workshop", "logo"]) {
      assert.equal(landingSamples(id).professionals[0].question, SAMPLES.find((s) => s.id === "permit")!.question, id);
    }
  });

  it("never show the same question twice", () => {
    for (const s of SAMPLES) {
      const { hero, professionals, family } = landingSamples(s.id);
      const questions = [hero, ...professionals, family].map((card) => card.question);
      assert.equal(new Set(questions).size, questions.length, s.id);
    }
  });

  it("keep the Also at home card as it is", () => {
    for (const s of SAMPLES) assert.equal(landingSamples(s.id).family.question, "Mom's birthday dinner. Which night works?");
  });
});

describe("landing footer link to Grill Them", () => {
  const href = (clarifyHost: boolean) => {
    const html = renderToStaticMarkup(createElement(ClarifyLanding, { sample: "counters", clarifyHost }));
    const link = html.match(/<a href="([^"]*)"[^>]*>← Open-source developer core: Grill Them<\/a>/);
    assert.ok(link, "footer link is on the page with its words unchanged");
    return link[1];
  };
  it("goes to https://grillthem.app/ on a pleaseclarify host, where / is this page", () => {
    assert.equal(href(true), "https://grillthem.app/");
  });
  it("stays / on grillthem.app/clarify", () => {
    assert.equal(href(false), "/");
  });
});

describe("answer card fields", () => {
  const listed = (multiSelect: boolean): QuestionSpec => ({ id: "q", header: "Q", prompt: "Which?", multiSelect, options: [{ label: "A" }, { label: "B" }], allowOther: true });
  const draft = (d: Partial<Draft>): Draft => ({ picked: [], other: false, own: "", note: "", noteOpen: false, ...d });

  it("does not count the optional note alone as an answer", () => {
    for (const multi of [false, true]) {
      assert.equal(isAnswered(listed(multi), draft({ note: "call me first" })), false);
      assert.equal(isAnswered(listed(multi), draft({ picked: ["A"], note: "call me first" })), true);
    }
    assert.equal(isAnswered(listed(false), draft({ other: true })), false);
    assert.equal(isAnswered(listed(false), draft({ other: true, own: "C" })), true);
  });

  it("keeps the note when a multi-select answer also has Other", () => {
    const q = listed(true);
    const d = draft({ picked: ["A"], other: true, own: "C", note: "call me first" });
    assert.deepEqual(toEntry(q, d), { selected: ["A"], otherText: "C\n\ncall me first" });
    assert.deepEqual(toSettled(q, d, false), { answer: "A, C", note: "call me first" });
  });

  it("drops the hidden note while a single-select answer is the client's own words", () => {
    const q = listed(false);
    const d = draft({ other: true, own: "C", note: "typed before Other" });
    assert.deepEqual(toEntry(q, d), { selected: [], otherText: "C" });
    assert.deepEqual(toSettled(q, d, false), { answer: "C" });
  });
});
