"use client";
import { Suspense, use, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { displayName } from "@/lib/supabase";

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
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-3 text-base text-white placeholder-white/35 outline-none transition focus:border-amber-300/60 focus:bg-white/[0.08]";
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
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState("");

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

  function pick(o: string) {
    setPicked(o);
    setText(o.slice(0, MAX));
    setErr("");
  }

  async function submit() {
    const answer = text.trim();
    if (!answer || state === "sending") return;
    setState("sending"); setErr("");
    try {
      const r = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ request_id: id, answer, answered_by: name.trim() || "Answered via link" }),
      });
      if (r.ok) { setState("done"); return; }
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
  if (!info) return <div className={card}><p className="text-white/50">Loading…</p></div>;
  if (state === "done") return <Message title={`Got it, thanks! ${asker} has your answer.`} body="You can close this page." />;
  if (info.status === "answered") return <Message title={`Already answered — ${asker} has your answer.`} body="Nothing more to do here." />;
  if (info.status === "expired") return <Message title="This question has expired." body="No action needed." />;
  if (info.status !== "pending" || !info.question)
    return <Message title="This link is not valid." body="Check that you opened the full link." />;

  const options = info.options ?? [];
  return (
    <div className={card}>
      <p className="text-sm font-medium text-amber-300/90">Quick question from {asker}</p>
      <h1 className="mt-2 text-2xl font-semibold leading-snug">{info.question}</h1>
      {info.context && <p className="mt-2 text-white/60">{info.context}</p>}

      {options.length > 0 && (
        <div className="mt-6 grid gap-2" role="radiogroup" aria-label="Choose an answer">
          {options.map((o) => {
            const on = picked === o;
            return (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={state === "sending"}
                onClick={() => pick(o)}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-base transition disabled:opacity-50 ${
                  on ? "border-amber-300 bg-amber-300/15 text-white" : "border-white/10 bg-white/[0.04] text-white/85 hover:border-white/25"
                }`}
              >
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-amber-300 bg-amber-300" : "border-white/30"}`}>
                  {on && <span className="h-2 w-2 rounded-full bg-black" />}
                </span>
                {o}
              </button>
            );
          })}
        </div>
      )}

      <label className="mt-5 block text-sm text-white/55" htmlFor="ans">
        {options.length ? (picked ? "Tweak your answer if you like" : "Or write your own") : "Your answer"}
      </label>
      <textarea
        id="ans"
        value={text}
        onChange={(e) => { setText(e.target.value); if (picked && e.target.value !== picked) setPicked(null); }}
        rows={3}
        maxLength={MAX}
        placeholder="Type a short reply"
        className={`${field} mt-1.5`}
      />
      <p className="mt-1 text-right text-xs text-white/35">{text.length}/{MAX}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Your name (optional)" className={field} />

      {err && (
        <p className="mt-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>
      )}

      <button
        type="button"
        disabled={state === "sending" || !text.trim()}
        onClick={submit}
        className="mt-5 w-full rounded-full bg-amber-400 px-6 py-3.5 text-base font-semibold text-black transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {state === "sending" ? "Sending…" : err ? "Retry: send answer" : "Send answer"}
      </button>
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
