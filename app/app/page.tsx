"use client";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";

type Grill = {
  id: string; recipient: string | null; question: string; status: string;
  answer: string | null; answered_by: string | null; created_at: string; answered_at: string | null;
};

const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none transition focus:border-ember/60 focus:bg-white/[0.07]";

export default function AppPage() {
  const [sb] = useState(() => supabaseBrowser());
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [events, setEvents] = useState<{ id: number; grill_id: string; event: string; at: string }[]>([]);
  const [ready, setReady] = useState(false);
  const [grills, setGrills] = useState<Grill[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  const [f, setF] = useState({ recipient: "", question: "", context: "", options: "", webhook: "" });

  useEffect(() => {
    try { setLinks(JSON.parse(localStorage.getItem("grill-links") || "{}")); } catch {}
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) { window.location.replace("/"); return; }
      setEmail(data.session.user.email ?? "unknown");
      setUserId(data.session.user.id);
      setReady(true);
    });
  }, [sb]);

  const load = useCallback(async () => {
    const { data } = await sb
      .from("grills")
      .select("id,recipient,question,status,answer,answered_by,created_at,answered_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (data) setGrills(data as Grill[]);
  }, [sb]);

  // Supabase Realtime: live updates for this user's grills (RLS limits rows to asker_user_id = auth.uid()).
  useEffect(() => {
    if (!ready || !userId) return;
    let ch: ReturnType<typeof sb.channel> | null = null;
    let cancelled = false;
    sb.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) sb.realtime.setAuth(data.session.access_token);
      ch = sb
        .channel(`grills-${userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "grills", filter: `asker_user_id=eq.${userId}` },
          () => load(),
        )
        .subscribe((st) => setLive(st === "SUBSCRIBED"));
    });
    return () => { cancelled = true; if (ch) sb.removeChannel(ch); };
  }, [ready, userId, sb, load]);

  const loadEvents = useCallback(async () => {
    const { data } = await sb.from("grill_events").select("id,grill_id,event,at").order("at", { ascending: false }).limit(12);
    if (data) setEvents(data);
  }, [sb]);

  useEffect(() => {
    if (!ready || !userId) return;
    loadEvents();
    const ch = sb
      .channel(`grill-events-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "grill_events" }, () => loadEvents())
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [ready, userId, sb, loadEvents]);

  useEffect(() => {
    if (!ready) return;
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [ready, load]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const { data } = await sb.auth.getSession();
      const options = f.options.split(",").map((o) => o.trim()).filter(Boolean);
      const body: Record<string, unknown> = { asker: email, question: f.question };
      if (f.recipient.trim()) body.recipient = f.recipient.trim();
      if (f.context.trim()) body.context = f.context.trim();
      if (options.length) body.options = options;
      if (f.webhook.trim()) body.webhook_url = f.webhook.trim();
      const r = await fetch("/api/grill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.detail || j.error || "Request failed");
      const next = { ...links, [j.request_id]: j.answer_page_url };
      setLinks(next);
      localStorage.setItem("grill-links", JSON.stringify(next));
      setF({ recipient: "", question: "", context: "", options: "", webhook: "" });
      load();
    } catch (x) { setErr(x instanceof Error ? x.message : "Something went wrong"); }
    setBusy(false);
  }

  async function copy(id: string) {
    await navigator.clipboard.writeText(links[id]);
    setCopied(id); setTimeout(() => setCopied(""), 1500);
  }

  if (!ready) return <main className="grid min-h-screen place-items-center text-white/50">Loading...</main>;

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
            <span className="hidden sm:inline">{email}</span>
            <button
              onClick={async () => { await sb.auth.signOut(); window.location.replace("/"); }}
              className="rounded-full border border-white/15 px-3 py-1.5 transition hover:bg-white/5"
            >Sign out</button>
          </div>
        </header>

        <form onSubmit={send} className="glow-card space-y-3 rounded-2xl border border-white/10 bg-[#141110]/90 p-5">
          <h1 className="text-xl font-semibold">Send a grill</h1>
          <input className={input} placeholder="Recipient label (name, email, handle)" value={f.recipient} onChange={(e) => setF({ ...f, recipient: e.target.value })} maxLength={200} />
          <textarea className={input} placeholder="Your one clarifying question" required rows={2} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} maxLength={2000} />
          <textarea className={input} placeholder="Context (optional)" rows={2} value={f.context} onChange={(e) => setF({ ...f, context: e.target.value })} maxLength={4000} />
          <input className={input} placeholder="Options, comma separated (optional)" value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} />
          <input className={input} placeholder="Webhook URL (optional, https)" type="url" value={f.webhook} onChange={(e) => setF({ ...f, webhook: e.target.value })} />
          {err && <p className="text-sm text-flame">{err}</p>}
          <button disabled={busy} className="bg-fire rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110 disabled:opacity-50">
            {busy ? "Sending..." : "Grill them"}
          </button>
        </form>

        <h2 className="mb-3 mt-10 flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-white/50">
          Your grills
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] normal-case tracking-normal ${live ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/15 text-white/40"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${live ? "pulse-dot bg-emerald-400" : "bg-white/30"}`} />
            {live ? "Live" : "Polling"}
          </span>
        </h2>
        <div className="space-y-3">
          {grills.length === 0 && <p className="text-sm text-white/40">Nothing yet. Send your first grill above.</p>}
          {grills.map((g) => (
            <div key={g.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-white/90">{g.question}</p>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                  g.status === "answered" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                  : g.status === "expired" ? "border-white/15 text-white/40"
                  : "border-ember/30 bg-ember/10 text-heat"}`}>{g.status}</span>
              </div>
              {g.recipient && <p className="mt-1 text-xs text-white/40">To {g.recipient}</p>}
              {g.answer && (
                <div className="mt-3 rounded-xl bg-fire px-4 py-3 text-sm text-white">
                  {g.answer}
                  {g.answered_by && <span className="mt-1 block text-xs text-white/70">{g.answered_by}</span>}
                </div>
              )}
              {g.status === "pending" && links[g.id] && (
                <div className="mt-3 flex items-center gap-2">
                  <input readOnly value={links[g.id]} className={`${input} text-xs`} onFocus={(e) => e.target.select()} />
                  <button onClick={() => copy(g.id)} className="shrink-0 rounded-full border border-white/15 px-3 py-2 text-xs transition hover:bg-white/5">
                    {copied === g.id ? "Copied" : "Copy answer link"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        <h2 className="mb-3 mt-10 text-sm font-medium uppercase tracking-wider text-white/50">Database activity</h2>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs">
          {events.length === 0 && <p className="text-white/40">No events yet.</p>}
          <ul className="space-y-1.5">
            {events.map((ev) => (
              <li key={ev.id} className="flex items-center justify-between gap-3 text-white/70">
                <span>
                  <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full ${ev.event === "answered" ? "bg-emerald-400" : ev.event === "expired" ? "bg-white/30" : "bg-ember"}`} />
                  grill {ev.grill_id.slice(0, 8)} {ev.event}
                </span>
                <span className="text-white/40">{new Date(ev.at).toLocaleTimeString()}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
