"use client";
import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { displayName } from "@/lib/supabase";
import SignInButton from "@/components/SignInButton";
import Confetti from "@/components/Confetti";
import { CheckIcon } from "@/components/icons";

type Info = {
  request_id?: string;
  status: "pending" | "answered" | "expired" | string;
  asker?: string;
  question?: string;
  context?: string | null;
  options?: string[] | null;
  expires_at?: string;
  error?: string;
};

const MAX = 400;
const field =
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-3 text-base text-white placeholder-white/35 outline-none transition focus:border-amber-300/60 focus:bg-white/[0.08] disabled:opacity-50";
const card = "w-full max-w-md rounded-3xl border border-white/10 bg-[#17130f]/95 p-6 shadow-2xl sm:p-7";

function Message({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className={card} role="status">
      <p className="text-xl font-semibold leading-snug">{title}</p>
      {body && <p className="mt-2 text-white/60">{body}</p>}
      {action}
    </div>
  );
}

function Skeleton() {
  return (
    <div className={card} aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div aria-hidden className="animate-pulse space-y-3 motion-reduce:animate-none">
        <div className="h-3.5 w-40 rounded-full bg-white/10" />
        <div className="h-7 w-full rounded-lg bg-white/10" />
        <div className="h-7 w-2/3 rounded-lg bg-white/10" />
        <div className="!mt-6 h-14 rounded-2xl bg-white/[0.06]" />
        <div className="h-14 rounded-2xl bg-white/[0.06]" />
        <div className="h-14 rounded-2xl bg-white/[0.06]" />
      </div>
    </div>
  );
}

function Done({ asker, answer }: { asker: string; answer: string }) {
  return (
    <div className={`${card} pop-in relative overflow-hidden text-center`} role="status">
      <Confetti count={18} />
      <div className="badge-pop relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-400/15 ring-1 ring-emerald-300/50 shadow-[0_0_50px_-8px_rgba(52,211,153,0.7)]">
        <svg aria-hidden width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.75} strokeLinecap="round" strokeLinejoin="round" className="text-emerald-300">
          <path className="check-draw" d="M5 13l4 4L19 7" />
        </svg>
      </div>
      <h1 className="relative mt-5 text-2xl font-semibold leading-snug">Got it, thanks! {asker} has your answer.</h1>
      {answer && <p className="relative mt-4 rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-left text-white/85">{answer}</p>}
      <p className="relative mt-4 text-white/55">You can close this page.</p>
      <section className="relative mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-4 text-left">
        <h2 className="font-semibold text-amber-100">Want easy follow-ups?</h2>
        <p className="mb-4 mt-1 text-sm leading-relaxed text-white/70">Sign in in one tap so {asker} can follow up without another link — or ask someone a quick question yourself.</p>
        <SignInButton variant="hero" label="Continue with Google" />
      </section>
    </div>
  );
}

function Answer({ id }: { id: string }) {
  const t = useSearchParams().get("t") ?? "";
  return <AnswerForm key={JSON.stringify([id, t])} id={id} t={t} />;
}

function AnswerForm({ id, t }: { id: string; t: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [sent, setSent] = useState("");
  const [err, setErr] = useState("");
  const note = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    setLoadErr(false); setInfo(null);
    try {
      const r = await fetch(`/api/status?id=${encodeURIComponent(id)}&t=${encodeURIComponent(t)}`, { cache: "no-store" });
      const j = (await r.json().catch(() => null)) as Info | null;
      if (!j) throw new Error("bad response");
      // 5xx with no usable status is a transient problem worth retrying; 4xx means the link is bad.
      if (r.status >= 500 && !j.status) throw new Error("server");
      setInfo(j.status ? j : { status: "invalid" });
    } catch {
      setLoadErr(true);
    }
  }, [id, t]);

  useEffect(() => { load(); }, [load]);

  const asker = displayName(info?.asker);
  const sending = state === "sending";

  function pick(o: string) {
    setPicked(o);
    setText(o.slice(0, MAX));
    setErr("");
  }

  function openNote() {
    setNoteOpen(true);
    // The field is inert while folded away, so focus it once React has opened it.
    requestAnimationFrame(() => note.current?.focus());
  }

  async function submit() {
    const answer = text.trim();
    if (!answer || sending) return;
    setState("sending"); setErr("");
    try {
      const r = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ request_id: id, answer, answered_by: name.trim() || "Answered via link" }),
      });
      if (r.ok) { setSent(answer); setState("done"); return; }
      const j = await r.json().catch(() => ({}));
      if (j.error === "already_answered") { setInfo((i) => ({ ...(i ?? {}), status: "answered" })); setState("idle"); return; }
      if (j.error === "expired") { setInfo((i) => ({ ...(i ?? {}), status: "expired" })); setState("idle"); return; }
      setErr(r.status >= 500 ? "Something went wrong on our side. Your answer is still here, try again." : "This link is not valid. Check that you opened the full link.");
    } catch {
      setErr("Couldn't reach the server. Check your connection and try again. Your answer is still here.");
    }
    setState("idle");
  }

  if (loadErr)
    return (
      <Message
        title="We couldn't load this question."
        body="It may be a connection hiccup."
        action={<button onClick={load} className="mt-5 rounded-full bg-amber-400 px-6 py-2.5 font-semibold text-black transition hover:bg-amber-300">Retry</button>}
      />
    );
  if (!info) return <Skeleton />;
  if (state === "done") return <Done asker={asker} answer={sent} />;
  if (info.status === "answered") return <Message title={`Already answered — ${asker} has your answer.`} body="Nothing more to do here." />;
  if (info.status === "expired") return <Message title="This question has expired." body="No action needed." />;
  if (info.status !== "pending" || !info.question)
    return <Message title="This link is not valid." body="Check that you opened the full link." />;

  const options = info.options ?? [];
  const hasOptions = options.length > 0;
  const showNote = !hasOptions || noteOpen;
  const ready = !!text.trim();

  return (
    <div className={`${card} pop-in`}>
      <p className="text-sm font-medium text-amber-300/90">Quick question from {asker}</p>
      <h1 className="mt-2 text-2xl font-semibold leading-snug">{info.question}</h1>
      {info.context && <p className="mt-2 text-white/60">{info.context}</p>}

      {hasOptions && (
        <div className="mt-6 grid gap-2.5" role="radiogroup" aria-label="Choose an answer">
          {options.map((o, i) => {
            const on = picked === o;
            return (
              <button
                key={`${i}:${o}`}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={sending}
                onClick={() => pick(o)}
                className={`flex min-h-14 items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left text-base transition active:scale-[0.98] disabled:opacity-50 ${
                  on
                    ? "border-amber-300 bg-amber-300/15 font-medium text-white ring-2 ring-amber-300/70 shadow-[0_10px_30px_-12px_rgba(251,191,36,0.6)]"
                    : "border-white/10 bg-white/[0.04] text-white/85 hover:border-white/25 hover:bg-white/[0.07]"
                }`}
              >
                <span className="min-w-0 break-words">{o}</span>
                {on ? (
                  <span className="badge-pop grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-300 text-black"><CheckIcon className="h-3.5 w-3.5" /></span>
                ) : (
                  <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border border-white/25" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {hasOptions && !noteOpen && (
        <button type="button" onClick={openNote} disabled={sending} className="mt-4 inline-flex items-center gap-1.5 rounded-full px-1 py-1 text-sm font-medium text-amber-200/90 underline decoration-amber-200/30 underline-offset-4 transition hover:text-amber-100 disabled:opacity-50">
          {picked ? "Edit or add a note" : "Write your own answer"}
        </button>
      )}

      {/* Folds open smoothly: a 0fr to 1fr grid row animates height without measuring anything. */}
      <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${showNote ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden" inert={!showNote}>
          <label className="mt-5 block text-sm text-white/55" htmlFor="ans">
            {hasOptions ? (picked ? "Edit your answer or add a note" : "Your own answer") : "Your answer"}
          </label>
          <textarea
            id="ans"
            ref={note}
            value={text}
            onChange={(e) => { setText(e.target.value); if (picked && !e.target.value.startsWith(picked)) setPicked(null); }}
            rows={3}
            maxLength={MAX}
            disabled={sending}
            placeholder="Type a short reply"
            className={`${field} mt-1.5`}
          />
          <p className="mt-1 text-right text-xs text-white/35">{text.length}/{MAX}</p>
        </div>
      </div>

      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} disabled={sending} aria-label="Your name (optional)" placeholder="Your name (optional)" autoComplete="given-name" className={`${field} ${showNote ? "mt-2" : "mt-4"}`} />

      {err && (
        <p className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>
      )}

      <button
        type="button"
        disabled={sending || !ready}
        aria-busy={sending}
        onClick={submit}
        className={`mt-5 flex w-full items-center justify-center gap-2.5 rounded-full px-6 py-4 text-base font-semibold transition ${
          sending ? "cursor-wait bg-amber-400/60 text-black/70"
          : ready ? "bg-amber-400 text-black shadow-[0_14px_40px_-12px_rgba(251,191,36,0.75)] hover:bg-amber-300 active:scale-[0.98]"
          : "cursor-not-allowed border border-white/10 bg-white/[0.06] text-white/35"
        }`}
      >
        {sending && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black/80" />}
        {sending ? "Sending…" : err ? "Retry: send answer" : "Send answer"}
      </button>
      {!ready && !sending && (
        <p className="mt-2.5 text-center text-xs text-white/40">{hasOptions ? "Tap an option, or write your own, to send." : "Type a short reply to send."}</p>
      )}
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-5 pb-28 pt-10">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden">
        <div className="absolute left-1/2 top-[-280px] h-[480px] w-[760px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(251,191,36,0.18),transparent)] blur-2xl" />
      </div>
      <div className="relative z-10 flex w-full justify-center">
        <Suspense fallback={null}><Answer id={id} /></Suspense>
      </div>
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#0b0a0a]/90 px-5 py-3 text-center text-xs text-white/55 backdrop-blur">
        This is one quick question. It never asks for passwords, codes, or payment.
      </footer>
    </main>
  );
}
