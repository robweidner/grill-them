"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabaseBrowser, displayName } from "@/lib/supabase";
import { GRILL_COLUMNS, stateOf, timeLabel, type Grill } from "@/lib/grills";
import { PRESETS, contextPhrase, contextSentence, isTone, safeAnswerUrl, shareLead, shareMessage, type Preset, type Tone } from "@/lib/share";
import { alertState, notifyAnswered, playChime, primeAudio, requestAlerts, type AlertState } from "@/lib/notify";
import FollowUpButton from "@/components/FollowUpButton";
import AnsweredBanner, { type Flip } from "@/components/AnsweredBanner";
import MessageBubble from "@/components/MessageBubble";
import OptionsBuilder, { blankOptions, optionsFrom, toOptions, type Opt } from "@/components/OptionsBuilder";
import ShareCard, { StatusPill, type ShareMeta } from "@/components/ShareCard";
import ToneToggle from "@/components/ToneToggle";
import { BellIcon, OpenIcon } from "@/components/icons";

type Form = { recipient: string; question: string; context: string; options: Opt[]; tone: Tone };
const blankForm = (tone: Tone): Form => ({ recipient: "", question: "", context: "", options: blankOptions(), tone });

const FAST_POLL = 2000; // while any grill is waiting for an answer
const IDLE_POLL = 15000; // nothing pending: just keep the list fresh
const MAX_BANNERS = 3; // the sticky banner stack must not cover the whole screen

const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none transition focus:border-ember/60 focus:bg-white/[0.07]";
const label = "mb-1.5 block px-1 text-xs font-medium uppercase tracking-wider text-white/50";
const pill = "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-xs transition hover:bg-white/5";
const headerPill = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 transition";

// Prefer the Google profile name; fall back to a capitalized email prefix.
function askerFor(user: User): string {
  const m = user.user_metadata ?? {};
  const n = (m.full_name || m.name || "").toString().trim();
  return displayName(n || user.email, "Someone");
}

function save(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

// Stored values are re-checked on the way in, so only real answer links ever reach an href.
function readLinks(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === "object") for (const [id, v] of Object.entries(raw)) { const url = safeAnswerUrl(v); if (url) out[id] = url; }
  return out;
}
function webhookMeta(source: unknown, status: unknown): Pick<ShareMeta, "webhookSource" | "webhookStatus"> {
  return {
    webhookSource: source === "secret" || source === "none" ? source : undefined,
    webhookStatus: typeof status === "number" || status === "failed" ? status : undefined,
  };
}

function readMeta(raw: unknown): Record<string, ShareMeta> {
  const out: Record<string, ShareMeta> = {};
  if (raw && typeof raw === "object")
    for (const [id, v] of Object.entries(raw as Record<string, { tone?: unknown; context?: unknown; webhookSource?: unknown; webhookStatus?: unknown }>))
      if (v && isTone(v.tone)) out[id] = { tone: v.tone, ...webhookMeta(v.webhookSource, v.webhookStatus), ...(typeof v.context === "string" && v.context ? { context: v.context } : {}) };
  return out;
}

// Clipboard for pages where the async API is blocked (older browsers, some embedded views).
function legacyCopy(text: string): boolean {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch { return false; }
}

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return legacyCopy(text); }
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
  const [live, setLive] = useState(false);
  const [events, setEvents] = useState<{ id: number; grill_id: string; event: string; at: string }[]>([]);
  const [grills, setGrills] = useState<Grill[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [meta, setMeta] = useState<Record<string, ShareMeta>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [copied, setCopied] = useState("");
  const [toast, setToast] = useState("");
  const [flips, setFlips] = useState<Flip[]>([]);
  const [unseen, setUnseen] = useState(0);
  const [canShare, setCanShare] = useState(false);
  const [alerts, setAlerts] = useState<AlertState>("unsupported");
  const [f, setF] = useState<Form>(() => blankForm("friendly"));
  // The grill on the big share card, and whether its link failed to save in this browser.
  const [card, setCard] = useState<Grill | null>(null);
  const [unsaved, setUnsaved] = useState("");

  // Last known status per grill. null until the first successful load, so old answers don't trigger the banner.
  const seen = useRef<Map<string, string> | null>(null);
  const ticket = useRef(0);
  const pending = useRef(true);
  // Restarts the poll loop now (set by the loop itself).
  const kick = useRef<() => void>(() => {});
  const questionInput = useRef<HTMLTextAreaElement>(null);
  const baseTitle = useRef("Grill Them");

  const linksKey = `grill-them:links:${user.id}`;
  const metaKey = `grill-them:share:${user.id}`;

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
    setAlerts(alertState());
    try {
      localStorage.removeItem("grill-links");
      setLinks(readLinks(JSON.parse(localStorage.getItem(linksKey) || "{}")));
      setMeta(readMeta(JSON.parse(localStorage.getItem(metaKey) || "{}")));
    } catch { /* Storage may be disabled. Links still work in this tab. */ }
  }, [linksKey, metaKey]);

  // Browsers only allow sound after a click or key press, so wake the audio on the first one.
  useEffect(() => {
    window.addEventListener("pointerdown", primeAudio, { once: true });
    window.addEventListener("keydown", primeAudio, { once: true });
    return () => { window.removeEventListener("pointerdown", primeAudio); window.removeEventListener("keydown", primeAudio); };
  }, []);

  const load = useCallback(async () => {
    const mine = ++ticket.current;
    let rows: Grill[];
    try {
      const { data, error } = await sb
        .from("grills")
        .select(GRILL_COLUMNS)
        .eq("asker_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      if (mine !== ticket.current) return; // a newer request owns the list now
      if (error || !data) { setLoadErr(error?.message || "Could not load your grills."); return; }
      rows = data as Grill[];
    } catch {
      if (mine === ticket.current) setLoadErr("Could not reach the server.");
      return;
    }
    setLoadErr("");
    const prev = seen.current;
    const fresh = prev ? rows.filter((g) => g.status === "answered" && prev.get(g.id) === "pending") : [];
    seen.current = new Map(rows.map((g) => [g.id, g.status]));
    pending.current = rows.some((g) => stateOf(g) === "pending");
    setGrills(rows);
    if (!fresh.length) return;

    // pending -> answered: banner, tab title, chime, and a system notification when allowed.
    setFlips((old) => [
      ...fresh.map(({ id, recipient, question, answer, answered_by, answered_at }) => ({ id, recipient, question, answer, answered_by, answered_at })),
      ...old.filter((x) => !fresh.some((g) => g.id === x.id)),
    ]);
    setUnseen((n) => n + fresh.length);
    playChime();
    for (const g of fresh) notifyAnswered(`${g.recipient || "Your friend"} answered “${g.question}”: ${g.answer ?? ""}`, g.id);
  }, [sb, user.id]);

  // Supabase Realtime: live updates for this user's grills (RLS limits rows to asker_user_id = auth.uid()).
  useEffect(() => {
    let ch: ReturnType<typeof sb.channel> | null = null;
    let cancelled = false;
    sb.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) sb.realtime.setAuth(data.session.access_token);
      ch = sb
        .channel(`grills-${user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "grills", filter: `asker_user_id=eq.${user.id}` },
          () => kick.current(),
        )
        .subscribe((st) => setLive(st === "SUBSCRIBED"));
    });
    return () => { cancelled = true; if (ch) sb.removeChannel(ch); };
  }, [user.id, sb]);

  const loadEvents = useCallback(async () => {
    const { data } = await sb.from("grill_events").select("id,grill_id,event,at").order("at", { ascending: false }).limit(12);
    if (data) setEvents(data);
  }, [sb]);

  useEffect(() => {
    loadEvents();
    const ch = sb
      .channel(`grill-events-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "grill_events" }, () => loadEvents())
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [user.id, sb, loadEvents]);

  // One request at a time: the next poll is scheduled only after the current one settles.
  useEffect(() => {
    let stopped = false;
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async (force = false) => {
      if (stopped) return;
      if (running) { again ||= force; return; }
      running = true;
      clearTimeout(timer);
      const started = Date.now();
      await load();
      running = false;
      if (stopped) return;
      if (again) { again = false; void tick(); return; }
      const every = pending.current ? FAST_POLL : IDLE_POLL;
      timer = setTimeout(tick, Math.max(250, every - (Date.now() - started)));
    };
    // A forced tick never gets dropped: if a request is in flight, one more runs right after it.
    kick.current = () => void tick(true);
    // Background tabs get their timers slowed down, so catch up the moment the tab is back.
    const wake = () => { if (document.visibilityState === "visible") void tick(); };
    void tick();
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      kick.current = () => {};
      clearTimeout(timer);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [load]);

  // "(1) Answered! — Grill Them" in the tab until the banner is dismissed or the window is looked at again.
  useEffect(() => {
    if (document.title) baseTitle.current = document.title;
    const base = baseTitle.current;
    return () => { document.title = base; };
  }, []);
  useEffect(() => {
    document.title = unseen > 0 ? `(${unseen}) Answered! — Grill Them` : baseTitle.current;
  }, [unseen]);
  useEffect(() => {
    const looked = () => { if (document.visibilityState === "visible") setUnseen(0); };
    window.addEventListener("focus", looked);
    document.addEventListener("visibilitychange", looked);
    return () => { window.removeEventListener("focus", looked); document.removeEventListener("visibilitychange", looked); };
  }, []);

  // An answered or expired grill's link is spent. Drop it from this browser.
  useEffect(() => {
    const spent = grills.filter((g) => g.status !== "pending" && (links[g.id] || meta[g.id])).map((g) => g.id);
    if (!spent.length) return;
    const nextLinks = { ...links };
    const nextMeta = { ...meta };
    for (const id of spent) { delete nextLinks[id]; delete nextMeta[id]; }
    setLinks(nextLinks); setMeta(nextMeta);
    save(linksKey, nextLinks); save(metaKey, nextMeta);
  }, [grills, links, meta, linksKey, metaKey]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const metaFor = (id: string): ShareMeta => meta[id] ?? { tone: "friendly" };
  const partsFor = (g: Grill) => ({ recipient: g.recipient, context: metaFor(g.id).context, question: g.question, tone: metaFor(g.id).tone });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr(""); setBusy(true);
    try {
      const { data } = await sb.auth.getSession();
      if (!data.session || data.session.user.id !== user.id) throw new Error("Your session changed. Sign in again to send.");
      const question = f.question.trim();
      if (!question) throw new Error("Add your question first.");
      const recipient = f.recipient.trim();
      const context = contextSentence(f.context);
      const options = toOptions(f.options);
      const body: Record<string, unknown> = { source: "app", asker: askerFor(user), question };
      if (recipient) body.recipient = recipient;
      if (context) body.context = context;
      if (options.length) body.options = options;
      const r = await fetch("/api/grill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.detail || j.error || `Request failed (${r.status})`);
      const url = safeAnswerUrl(j.answer_page_url);
      const id = typeof j.request_id === "string" ? j.request_id : "";
      if (!url || !id) throw new Error("The server did not return an answer link.");

      const why = contextPhrase(f.context);
      const nextLinks = { ...links, [id]: url };
      const nextMeta = { ...meta, [id]: { tone: f.tone, ...webhookMeta(j.webhook_source, j.webhook_status), ...(why ? { context: why } : {}) } };
      setLinks(nextLinks); setMeta(nextMeta);
      const stored = save(linksKey, nextLinks);
      save(metaKey, nextMeta);
      setUnsaved(stored ? "" : id);

      // Show it right away, and remember it as pending so a fast answer still counts as a flip.
      const row: Grill = {
        id, recipient: recipient || null, question, status: "pending", answer: null, answered_by: null, answered_at: null,
        expires_at: typeof j.expires_at === "string" ? j.expires_at : null, created_at: new Date().toISOString(),
      };
      (seen.current ??= new Map()).set(id, "pending");
      pending.current = true;
      ticket.current++; // a poll already in flight predates this grill: ignore its snapshot
      setGrills((gs) => [row, ...gs.filter((g) => g.id !== id)]);
      setCard(row);
      setF(blankForm(f.tone));
      kick.current(); // switch to the 2-second cadence right now
    } catch (x) { setErr(x instanceof Error ? x.message : "Something went wrong"); }
    setBusy(false);
  }

  async function copy(key: string, text: string) {
    if (await copyText(text)) {
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? "" : c)), 1800);
    } else setToast("Couldn't copy. Select the text and copy it by hand.");
  }

  async function share(text: string) {
    try { await navigator.share({ text }); }
    catch (x) {
      if (x instanceof DOMException && x.name === "AbortError") return; // closed the share sheet
      setToast((await copyText(text)) ? "Sharing isn't available here, so the message was copied instead." : "Couldn't share. Select the text and copy it by hand.");
    }
  }

  function setTone(id: string, tone: Tone) {
    const next = { ...meta, [id]: { ...metaFor(id), tone } };
    setMeta(next);
    save(metaKey, next);
  }

  async function enableAlerts() {
    primeAudio();
    const state = await requestAlerts();
    setAlerts(state);
    if (state === "granted") playChime();
  }

  function dismiss(id: string) {
    setFlips((x) => x.filter((y) => y.id !== id));
    setUnseen((n) => Math.max(0, n - 1));
  }

  function followUp(grill: Flip) {
    const excerpt = (grill.answer || "").trim().replace(/\s+/g, " ").slice(0, 120).trimEnd();
    setErr("");
    setF({
      ...blankForm(f.tone),
      recipient: grill.recipient || grill.answered_by || "",
      context: excerpt ? `follow up on "${excerpt}"` : "",
    });
    if (card?.id === grill.id) setCard(null);
    if (flips.some((flip) => flip.id === grill.id)) dismiss(grill.id);
    requestAnimationFrame(() => {
      const field = questionInput.current;
      field?.focus({ preventScroll: true });
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      field?.form?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  }

  function applyPreset(p: Preset) {
    setErr("");
    setF({ recipient: p.recipient, question: p.question, context: p.context, options: optionsFrom(p.options), tone: p.tone });
  }

  const typedOptions = toOptions(f.options);
  const activePreset = PRESETS.find((p) =>
    p.recipient === f.recipient && p.question === f.question && p.context === f.context && p.tone === f.tone
    && p.options.length === typedOptions.length && p.options.every((o, i) => o === typedOptions[i]))?.id;
  const dirty = !!(f.recipient || f.question || f.context || f.options.some((o) => o.value));
  const cardGrill = card && (grills.find((g) => g.id === card.id) ?? card);

  return (
    <main className="relative min-h-screen">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden">
        <div className="grid-bg absolute inset-0" />
        <div className="absolute left-1/2 top-[-300px] h-[520px] w-[800px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,106,26,0.35),rgba(225,29,46,0.12),transparent)] blur-2xl" />
      </div>
      <div className="relative z-10 mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <header className="mb-8 flex items-center justify-between gap-3">
          <a href="/" className="shrink-0 font-semibold tracking-tight">Grill <span className="text-fire">Them</span></a>
          <div className="flex items-center gap-2 text-sm text-white/60 sm:gap-3">
            {alerts === "default" && (
              <button type="button" onClick={enableAlerts} aria-label="Enable browser alerts" className={`${headerPill} border-amber-300/40 bg-amber-300/10 text-amber-100 hover:bg-amber-300/20`}>
                <BellIcon className="h-3.5 w-3.5" /><span>Enable <span className="hidden sm:inline">browser </span>alerts</span>
              </button>
            )}
            {alerts === "granted" && (
              <button type="button" onClick={() => { primeAudio(); playChime(); }} title="Browser alerts are on. Tap to hear the answer chime." className={`${headerPill} border-emerald-400/40 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20`}>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />Alerts on
              </button>
            )}
            {alerts === "denied" && (
              <span title="Notifications are blocked for this site. Allow them in your browser's site settings. The banner and chime still work." className={`${headerPill} border-white/10 text-white/40`}>Alerts blocked</span>
            )}
            <span className="hidden md:inline">{askerFor(user)}</span>
            <button
              type="button"
              onClick={async () => { await sb.auth.signOut(); window.location.replace("/"); }}
              className={`${headerPill} border-white/15 hover:bg-white/5`}
            >Sign out</button>
          </div>
        </header>

        {flips.length > 0 && (
          <div className="sticky top-3 z-30 mb-6 space-y-3" role="status" aria-live="polite">
            {flips.slice(0, MAX_BANNERS).map((fl) => <AnsweredBanner key={fl.id} flip={fl} onFollowUp={() => followUp(fl)} busy={busy} onDismiss={() => dismiss(fl.id)} />)}
            {flips.length > MAX_BANNERS && (
              <button type="button" onClick={() => { setFlips([]); setUnseen(0); }} className="w-full rounded-full border border-emerald-300/50 bg-emerald-800 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700">
                +{flips.length - MAX_BANNERS} more answered. Dismiss all
              </button>
            )}
          </div>
        )}

        {cardGrill && (
          <ShareCard
            key={cardGrill.id}
            grill={cardGrill}
            link={links[cardGrill.id]}
            meta={metaFor(cardGrill.id)}
            canShare={canShare}
            copied={copied}
            unsaved={unsaved === cardGrill.id}
            onCopy={copy}
            onShare={share}
            onTone={(tone) => setTone(cardGrill.id, tone)}
            onFollowUp={() => followUp(cardGrill)}
            busy={busy}
            onClose={() => setCard(null)}
          />
        )}

        <div className="mb-3">
          <p className="mb-2 px-1 text-xs font-medium uppercase tracking-wider text-white/50">
            Quick start <span className="normal-case tracking-normal text-white/35">· one tap fills everything</span>
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PRESETS.map((p) => {
              const on = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => applyPreset(p)}
                  className={`group rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.97] ${
                    on ? "border-ember/70 bg-ember/15 shadow-[0_10px_30px_-14px_rgba(255,106,26,0.9)]" : "border-white/10 bg-white/[0.04] hover:border-ember/40 hover:bg-white/[0.07]"
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <span aria-hidden className="text-xl transition group-hover:scale-110">{p.emoji}</span>
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${p.work ? "bg-sky-400/15 text-sky-200" : "bg-heat/15 text-heat"}`}>{p.work ? "Work" : "Personal"}</span>
                  </span>
                  <span className="mt-1.5 block text-sm font-semibold text-white/90">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={send} className="glow-card space-y-4 rounded-3xl border border-white/10 bg-[#141110]/90 p-5 sm:p-6">
          <h1 className="text-xl font-semibold">Build your grill</h1>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block">
                <span className={label}>Who are you asking?</span>
                <input className={input} placeholder="Sam, or a bot slug like grok" value={f.recipient} onChange={(e) => setF({ ...f, recipient: e.target.value })} maxLength={200} />
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2 px-1 text-xs">
                <span className="text-white/50">Grilling Buddies</span>
                <button
                  type="button"
                  aria-pressed={f.recipient === "My Wife"}
                  onClick={() => setF((current) => ({ ...current, recipient: "My Wife" }))}
                  className="rounded-full border border-white/15 px-3 py-1.5 text-white/75 transition hover:border-amber-300/50 aria-pressed:border-amber-300/60 aria-pressed:bg-amber-300/15 aria-pressed:text-amber-100"
                >
                  🤖 My Wife · Grok Bot
                </button>
              </div>
            </div>
            <label className="block">
              <span className={label}>Why you&apos;re asking <span className="normal-case tracking-normal text-white/35">(optional)</span></span>
              <span className="flex items-center rounded-xl border border-white/10 bg-white/[0.04] transition focus-within:border-ember/60 focus-within:bg-white/[0.07]">
                <span aria-hidden className="whitespace-nowrap pl-3.5 text-sm text-white/45">To help</span>
                <input
                  className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm text-white placeholder-white/30 outline-none"
                  aria-label="Why you're asking. Finishes the sentence: To help"
                  placeholder="book dinner for Saturday"
                  value={f.context}
                  onChange={(e) => setF({ ...f, context: e.target.value })}
                  maxLength={3900}
                />
              </span>
            </label>
          </div>
          <label className="block">
            <span className={label}>Your one question</span>
            <textarea ref={questionInput} className={input} placeholder="What are you in the mood for?" required rows={2} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} maxLength={2000} />
          </label>

          <OptionsBuilder value={f.options} onChange={(options) => setF({ ...f, options })} disabled={busy} />

          <div className="rounded-2xl border border-white/10 bg-black/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-1 text-xs font-medium uppercase tracking-wider text-white/50">Message tone</span>
              <ToneToggle value={f.tone} onChange={(tone) => setF({ ...f, tone })} />
            </div>
            <MessageBubble className="mt-3" lead={shareLead({ recipient: f.recipient, context: f.context, question: f.question.trim() || "Your question shows up here.", tone: f.tone })} />
            <p className="mt-2 px-1 text-xs text-white/35">Live preview of your ready-to-paste message.</p>
          </div>

          {err && <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">{err}</p>}
          <div className="flex items-center gap-3">
            <button disabled={busy} className="bg-fire rounded-full px-7 py-3 text-sm font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-wait disabled:opacity-50">
              {busy ? "Creating…" : "Grill them"}
            </button>
            {dirty && !busy && (
              <button type="button" onClick={() => { setErr(""); setF(blankForm(f.tone)); }} className="rounded-full px-3 py-2 text-sm text-white/45 transition hover:text-white">Clear</button>
            )}
          </div>
        </form>

        <h2 className="mb-3 mt-10 flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-white/50">
          Your grills
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] normal-case tracking-normal ${live ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-white/15 text-white/40"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${live ? "pulse-dot bg-emerald-400" : "bg-white/30"}`} />
            {live ? "Live" : "Polling"}
          </span>
        </h2>
        {loadErr && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200" role="alert">
            <span>Couldn&apos;t refresh your grills: {loadErr}</span>
            <button type="button" onClick={() => kick.current()} className={pill}>Retry</button>
          </div>
        )}
        <div className="space-y-3">
          {grills.length === 0 && !loadErr && <p className="text-sm text-white/40">Nothing yet. Tap a quick start above and send your first grill.</p>}
          {grills.map((g) => {
            const state = stateOf(g);
            const link = links[g.id];
            return (
              <div key={g.id} className={`rounded-2xl border p-4 transition ${state === "answered" ? "border-emerald-400/20 bg-emerald-400/[0.04]" : "border-white/10 bg-white/[0.03]"}`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-white/90">{g.question}</p>
                  <StatusPill grill={g} />
                </div>
                <p className="mt-1 text-xs text-white/40">{[g.recipient && `To ${g.recipient}`, timeLabel(g.created_at)].filter(Boolean).join(" · ")}</p>
                {g.answer && (
                  <div className="mt-3 rounded-xl bg-fire px-4 py-3 text-sm text-white">
                    {g.answer}
                    <span className="mt-1 block text-xs text-white/75">{[g.answered_by, timeLabel(g.answered_at)].filter(Boolean).join(" · ")}</span>
                  </div>
                )}
                {state === "answered" && <div className="mt-3"><FollowUpButton onClick={() => followUp(g)} disabled={busy} /></div>}
                {state === "pending" && link && (
                  <div className="mt-3 space-y-2">
                    <input readOnly aria-label="Answer link" value={link} className={`${input} text-xs`} onFocus={(e) => e.target.select()} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => copy(`m:${g.id}`, shareMessage(partsFor(g), link))} className={`${pill} border-ember/40 text-heat`}>
                        {copied === `m:${g.id}` ? "Copied" : "Copy message"}
                      </button>
                      <button type="button" onClick={() => copy(`l:${g.id}`, link)} className={pill}>
                        {copied === `l:${g.id}` ? "Copied" : "Copy link"}
                      </button>
                      <a href={link} target="_blank" rel="noopener noreferrer" className={pill}>Open<OpenIcon className="h-3 w-3" /></a>
                      {cardGrill?.id !== g.id && <button type="button" onClick={() => setCard(g)} className={pill}>Share card</button>}
                    </div>
                  </div>
                )}
                {state === "pending" && !link && <p className="mt-2 text-xs text-white/35">The answer link stays in the browser or agent that created this grill.</p>}
              </div>
            );
          })}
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

      {toast && (
        <p role="alert" className="pop-in fixed inset-x-4 bottom-5 z-40 mx-auto max-w-sm rounded-2xl border border-white/15 bg-[#1c1815] px-4 py-3 text-center text-sm text-white shadow-2xl">{toast}</p>
      )}
    </main>
  );
}
