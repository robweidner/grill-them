"use client";
import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

type Info = { status: string; asker?: string; question?: string; context?: string | null; options?: string[]; answer?: string | null };

function Answer({ id }: { id: string }) {
  const t = useSearchParams().get("t") ?? "";
  const [info, setInfo] = useState<Info | null>(null);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/status?id=${encodeURIComponent(id)}&t=${encodeURIComponent(t)}`)
      .then((r) => r.json()).then(setInfo).catch(() => setInfo({ status: "error" }));
  }, [id, t]);

  async function submit(answer: string) {
    if (!answer.trim()) return;
    setState("sending"); setErr("");
    const r = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
      body: JSON.stringify({ request_id: id, answer, answered_by: name.trim() || "Link answer" }),
    });
    if (r.ok) setState("done");
    else {
      const j = await r.json().catch(() => ({}));
      setErr(j.error === "already_answered" ? "This question was already answered." : j.error === "expired" ? "This link has expired." : "That link is not valid.");
      setState("idle");
    }
  }

  const card = "glow-card w-full max-w-lg rounded-2xl border border-white/10 bg-[#141110]/90 p-6";
  if (!info) return <div className={card}><p className="text-white/50">Loading...</p></div>;
  if (state === "done" || info.status === "answered")
    return (
      <div className={card}>
        <p className="text-lg font-semibold">{state === "done" ? "Thanks, answered." : "Already answered."}</p>
        <p className="mt-1 text-sm text-white/50">The answer is on its way back to whoever asked.</p>
      </div>
    );
  if (!info.question)
    return <div className={card}><p className="font-semibold">This link is not valid</p><p className="mt-1 text-sm text-white/50">Check that you opened the full link.</p></div>;
  if (info.status === "expired") return <div className={card}><p className="font-semibold">This question has expired.</p></div>;

  return (
    <div className={card}>
      <p className="text-xs uppercase tracking-wider text-heat">{info.asker} needs a quick answer</p>
      <h1 className="mt-2 text-xl font-semibold leading-snug">{info.question}</h1>
      {info.context && <p className="mt-2 text-sm text-white/60">{info.context}</p>}
      {info.options && info.options.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {info.options.map((o) => (
            <button key={o} disabled={state === "sending"} onClick={() => submit(o)}
              className="bg-fire rounded-full px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50">{o}</button>
          ))}
        </div>
      )}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={4000}
        placeholder={info.options?.length ? "Or type your own answer" : "Type your answer"}
        className="mt-5 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-ember/60" />
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="Your name (optional)"
        className="mt-2 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none focus:border-ember/60" />
      {err && <p className="mt-2 text-sm text-flame">{err}</p>}
      <button disabled={state === "sending" || !text.trim()} onClick={() => submit(text)}
        className="bg-fire mt-4 rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110 disabled:opacity-50">
        {state === "sending" ? "Sending..." : "Send answer"}
      </button>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <main className="relative grid min-h-screen place-items-center px-5 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden">
        <div className="absolute left-1/2 top-[-300px] h-[520px] w-[800px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,106,26,0.35),rgba(225,29,46,0.12),transparent)] blur-2xl" />
      </div>
      <div className="relative z-10 flex w-full flex-col items-center gap-6">
        <a href="/" className="font-semibold tracking-tight">Grill <span className="text-fire">Them</span></a>
        <Suspense fallback={null}><Answer id={id} /></Suspense>
      </div>
    </main>
  );
}
