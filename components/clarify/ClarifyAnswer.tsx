"use client";
import { useEffect, useMemo, useState } from "react";
import { normalizeQuestions } from "@/lib/core/types";
import { hasYourAnswer, senderLine, senderName, thankYou } from "@/lib/clarify/answer";
import type { AnswerLink } from "@/app/a/[id]/useAnswerLink";
import QuestionForm, { type ClarifySubmission } from "./QuestionForm";
import { AnswerBox, QuietMessage, SettledHeading, Shell, Skeleton, cardClass, focusRing } from "./ui";

// What a client sees when they open a Please Clarify answer link. It ends at Settled: no sign-in, no
// call to action. It promises no email or note, because nothing confirms the client gets one.

const TITLE = "A question for you";
const COULD_NOT_SEND = "We could not send your answer. It is still here. Please try again.";

export function ClientSettled({ asker, submission }: { asker: string; submission: ClarifySubmission }) {
  return (
    <div role="status" className={`${cardClass} mt-6 px-6 pb-7 pt-7 sm:mt-24`}>
      <SettledHeading line={hasYourAnswer(asker)} />
      {submission.entries.length > 0 && <AnswerBox entries={submission.entries} />}
      <p className="mt-[22px] text-[15px] leading-[22px] text-walnut">{thankYou(submission.name)}</p>
    </div>
  );
}

export default function ClarifyAnswer({ link }: { link: AnswerLink }) {
  const { info, loadErr, load, state, error } = link;
  const [submission, setSubmission] = useState<ClarifySubmission | null>(null);
  const asker = senderName(info?.asker);
  const questions = useMemo(() => (info ? normalizeQuestions(info) : []), [info]);

  // On a grillthem.app link the server title is the neutral Grill Them one. Use this brand's words instead.
  useEffect(() => { document.title = TITLE; }, []);

  async function submit(next: ClarifySubmission) {
    setSubmission(next);
    await link.submit(next);
  }

  let body: React.ReactNode;
  if (loadErr) {
    body = (
      <QuietMessage
        title="We could not load this question."
        body="It may be the connection."
        action={<button type="button" onClick={load} className={`mt-3.5 h-12 rounded-full bg-sage px-6 text-base font-semibold text-card transition hover:bg-[#1F4539] ${focusRing}`}>Try again</button>}
      />
    );
  } else if (!info) {
    body = <Skeleton />;
  } else if (state === "done" && submission) {
    body = <ClientSettled asker={asker} submission={submission} />;
  } else if (info.status === "answered") {
    body = <QuietMessage title="This one is already settled." body={`${hasYourAnswer(asker)} There is nothing more to do.`} />;
  } else if (info.status === "expired") {
    body = <QuietMessage title="This question has closed." body="You do not need to do anything." />;
  } else if (info.status !== "pending" || questions.length === 0) {
    body = <QuietMessage title="This link did not open a question." body="Please check that you opened the whole link." />;
  } else {
    body = (
      <QuestionForm
        sender={senderLine(asker, null, questions.length)}
        context={info.context}
        questions={questions}
        withNote
        sending={state === "sending"}
        error={error ? COULD_NOT_SEND : ""}
        onSubmit={submit}
      />
    );
  }

  return <Shell>{body}</Shell>;
}
