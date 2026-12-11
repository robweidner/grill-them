"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser, displayName } from "@/lib/supabase";

type Grill = {
  id: string; recipient: string | null; question: string; status: string; expires_at: string | null;
  answer: string | null; answered_by: string | null; created_at: string; answered_at: string | null;
};
type Flip = { id: string; recipient: string | null; question: string; answer: string | null; answered_by: string | null };

const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none transition focus:border-ember/60 focus:bg-white/[0.07]";
const pill = "shrink-0 rounded-full border border-white/15 px-3 py-2 text-xs transition hover:bg-white/5";

// Prefer the Google profile name; fall back to a capitalized email prefix.
function askerFor(user: User): string {
  const m = user.user_metadata ?? {};
  const n = (m.full_name || m.name || "").toString().trim();
  return displayName(n || user.email, "Someone");
}

const isExpired = (g: Grill) => g.status === "expired" || (g.status === "pending" && !!g.expires_at && new Date(g.expires_at) < new Date());

function shareMessage(g: Grill, link: string) {
  const hi = g.recipient ? `Hey ${g.recipient}!` : "Hey!";
  return `${hi} Quick question: ${g.question} Tap to answer (5 sec): ${link}`;
}

export default function AppPage() {
  const [sb] = useState(() => supabaseBrowser());
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session) window.location.replace("/");
    });
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (!user) return <main className="grid min-h-screen place-items-center text-white/50">Loading...</main>;
  return <Dashboard key={user.id} user={user} sb={sb} />;
}

function Dashboard({ user, sb }: { user: User; sb: ReturnType<typeof supabaseBrowser> }) {
  const [grills, setGrills] = useState<Grill[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [copied, setCopied] = useState("");
  const [flips, setFlips] = useState<Flip[]>([]);
  const [canShare, setCanShare] = useState(false);
  const [f, setF] = useState({ recipient: "", question: "", context: "", options: "" });
  // Last known status per grill. null until the first successful load, so old answers don't trigger the banner.
  const seen = useRef<Map<string, string> | null>(null);

  const linksKey = `grill-them:links:${user.id}`;

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
    try {
      localStorage.removeItem("grill-links");
      const saved = JSON.parse(localStorage.getItem(linksKey) || "{}");
      if (saved && typeof saved === "object") setLinks(saved);
    } catch { /* Storage may be disabled. Links still work in this tab. */ }
  }, [linksKey]);

  const load = useCallback(async () => {
    const { data, error } = await sb
      .from("grills")
      .select("id,recipient,question,status,expires_at,answer,answered_by,created_at,answered_at")
      .eq("asker_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error || !data) { setLoadErr(error?.message || "Could not load your grills."); return; }
    setLoadErr("");
    const rows = data as Grill[];
    const prev = seen.current;
    if (prev) {
      const fresh = rows.filter((g) => g.status === "answered" && prev.get(g.id) === "pending");
      if (fresh.length) setFlips((fl) => [...fresh.map(({ id, recipient, question, answer, answered_by }) => ({ id, recipient, question, answer, answered_by })), ...fl]);
    }
    seen.current = new Map(rows.map((g) => [g.id, g.status]));
    setGrills(rows);
  }, [sb, user.id]);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const { data } = await sb.auth.getSession();
      if (!data.session || data.session.user.id !== user.id) throw new Error("Your session changed. Sign in again to send.");
      const options = f.options.split(",").map((o) => o.trim()).filter(Boolean);
      const body: Record<string, unknown> = { source: "app", asker: askerFor(user), question: f.question.trim() };
      if (f.recipient.trim()) body.recipient = f.recipient.trim();
      if (f.context.trim()) body.context = f.context.trim();
      if (options.length) body.options = options;
      const r = await fetch("/api/grill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || j.error || `Request failed (${r.status})`);
      if (!j.answer_page_url) throw new Error("The server did not return an answer link.");
      const next = { ...links, [j.request_id]: j.answer_page_url };
      setLinks(next);
      try { localStorage.setItem(linksKey, JSON.stringify(next)); }
      catch { setErr("Question created. Copy the link before closing this tab."); }
      setF({ recipient: "", question: "", context: "", options: "" });
      load();
    } catch (x) { setErr(x instanceof Error ? x.message : "Something went wrong"); }
    setBusy(false);
  }

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key); setTimeout(() => setCopied(""), 1500);
    } catch { setErr("Couldn't copy. Select the link and copy it by hand."); }
  }

  async function share(g: Grill, link: string) {
    try { await navigator.share({ text: shareMessage(g, link) }); } catch { /* user cancelled */ }
  }

  return (
    <main className="relative min-h-screen">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden">
        <div className="grid-bg absolute inset-0" />
        <div className="absolute left-1/2 top-[-300px] h-[520px] w-[800px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,106,26,0.35),rgba(225,29,46,0.12),transparent)] blur-2xl" />
      </div>
      <div className="relative z-10 mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <header className="mb-8 flex items-center justify-between">
          <a href="/" className="font-semibold tracking-tight">Grill <span className="text-fire">Them</span></a>
          <div className="flex items-center gap-3 text-sm text-white/60">
            <span className="hidden sm:inline">{askerFor(user)}</span>
            <button
              onClick={async () => { await sb.auth.signOut(); window.location.replace("/"); }}
              className="rounded-full border border-white/15 px-3 py-1.5 transition hover:bg-white/5"
            >Sign out</button>
          </div>
        </header>

        {flips.length > 0 && (
          <div className="mb-6 space-y-3" aria-live="polite">
            {flips.map((fl) => (
              <div key={fl.id} className="relative rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-4 pr-12 shadow-[0_0_40px_-10px_rgba(16,185,129,0.6)]">
                <p className="text-base font-semibold text-emerald-200">Your friend got back to you!</p>
                <p className="mt-1 text-sm text-white/70">
                  {fl.recipient ? <><span className="text-white/90">{fl.recipient}</span> answered: </> : "Answered: "}
                  <span className="italic">{fl.question}</span>
                </p>
                <p className="mt-2 rounded-xl bg-emerald-400/20 px-3 py-2 text-sm font-medium text-white">{fl.answer}</p>
                {fl.answered_by && <p className="mt-1 text-xs text-white/50">{fl.answered_by}</p>}
                <button
                  aria-label="Dismiss"
                  onClick={() => setFlips((x) => x.filter((y) => y.id !== fl.id))}
                  className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
                >✕</button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={send} className="glow-card space-y-3 rounded-2xl border border-white/10 bg-[#141110]/90 p-5">
          <h1 className="text-xl font-semibold">Send a grill</h1>
          <div>
            <input className={input} placeholder="Recipient" value={f.recipient} onChange={(e) => setF({ ...f, recipient: e.target.value })} maxLength={200} />
            <p className="mt-1 px-1 text-xs text-white/40">Name or bot slug (e.g. Sam or grok)</p>
          </div>
          <textarea className={input} placeholder="Your one clarifying question" required rows={2} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} maxLength={2000} />
          <textarea className={input} placeholder="Context (optional)" rows={2} value={f.context} onChange={(e) => setF({ ...f, context: e.target.value })} maxLength={4000} />
          <input className={input} placeholder="Options, comma separated (optional)" value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
          {err && <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
          <button disabled={busy} className="bg-fire rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110 disabled:opacity-50">
            {busy ? "Sending..." : "Grill them"}
          </button>
        </form>

        <h2 className="mb-3 mt-10 text-sm font-medium uppercase tracking-wider text-white/50">Your grills</h2>
        {loadErr && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">
            <span>Couldn&apos;t refresh your grills: {loadErr}</span>
            <button onClick={load} className={pill}>Retry</button>
          </div>
        )}
        <div className="space-y-3">
          {grills.length === 0 && !loadErr && <p className="text-sm text-white/40">Nothing yet. Send your first grill above.</p>}
          {grills.map((g) => {
            const expired = isExpired(g);
            const label = g.status === "answered" ? "answered" : expired ? "expired" : "pending";
            const link = links[g.id];
            return (
              <div key={g.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-white/90">{g.question}</p>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                    label === "answered" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                    : label === "expired" ? "border-white/15 text-white/40"
                    : "border-ember/30 bg-ember/10 text-heat"}`}>{label}</span>
                </div>
                {g.recipient && <p className="mt-1 text-xs text-white/40">To {g.recipient}</p>}
                {g.answer && (
                  <div className="mt-3 rounded-xl bg-fire px-4 py-3 text-sm text-white">
                    {g.answer}
                    {g.answered_by && <span className="mt-1 block text-xs text-white/70">{g.answered_by}</span>}
                  </div>
                )}
                {label === "pending" && link && (
                  <div className="mt-3 space-y-2">
                    <input readOnly value={link} className={`${input} text-xs`} onFocus={(e) => e.target.select()} />
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => copy(`m:${g.id}`, shareMessage(g, link))} className={`${pill} border-ember/40 text-heat`}>
                        {copied === `m:${g.id}` ? "Copied" : "Copy message"}
                      </button>
                      <button onClick={() => copy(`l:${g.id}`, link)} className={pill}>
                        {copied === `l:${g.id}` ? "Copied" : "Copy link"}
                      </button>
                      {canShare && <button onClick={() => share(g, link)} className={pill}>Share…</button>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
