"use client";
import { useEffect, useRef, useState } from "react";
import { BRANDS, isClarifyHost, trackBrandEvent, type BrandVariant } from "@/lib/cloud/brand";
import SignInButton from "@/components/SignInButton";
import TryItButton from "@/components/TryItButton";
import AnsweredCounter from "@/components/AnsweredCounter";
import ShareButton from "@/components/ShareButton";
const REPO = "https://github.com/robweidner/grill-them";

const steps = [
  {
    n: "01",
    title: "Your agent asks",
    body: "Your agent, or you, asks for clarification through a single MCP tool call.",
  },
  {
    n: "02",
    title: "The right person gets pinged",
    body: "They get a private 1-tap link, or their own bot gets woken by a webhook. No sign-in, no app to install.",
  },
  {
    n: "03",
    title: "The answer flows back",
    body: "Their answer goes straight back to your agent. No polling, no babysitting.",
  },
];

type UseCase = { tag: string; title: string; before: string; demo: string; caption: string; flow: string[]; live: string[]; next: string[] };

const useCases: UseCase[] = [
  {
    tag: "Personal",
    demo: "personal-demo",
    caption: "Simulated walkthrough. The 1-tap answer link and the answered alert are live tonight.",
    title: "Christmas gifts and dinner plans, without the homework.",
    before: "Stop texting “What do you want?” and handing your friends homework.",
    flow: [
      "Your AI asks one sharp question: “Cozy, useful, or a splurge?”",
      "Their AI, or a 1-tap phone link, suggests thoughtful answers in context",
      "They tap once",
      "Your AI picks up where it left off and books, buys, or plans",
    ],
    live: ["1-tap answer link, no sign-in", "Webhook wakes their bot (e.g. Grok)", "Answer flows back to your agent over MCP"],
    next: ["Contact book of the people you grill", "Their AI drafts the answer for them"],
  },
  {
    tag: "Work",
    demo: "work-demo",
    caption: "Simulated walkthrough. Slack in-channel grilling and the Linear hand-off are coming next.",
    title: "Vague request in, ready-to-build ticket out.",
    before: "“Can we add invites?” lands in Slack. Your agent stalls. Nobody owns the follow-up.",
    flow: [
      "Grill Them asks the requester the questions the build actually needs",
      "Answers are collected where the team already talks",
      "Ends as a clean, ready-to-build Linear ticket",
      "Consultants and agencies: replace intake forms and the first discovery call with “Answer with my AI”",
    ],
    live: ["Any agent asks via one MCP tool call", "Dashboard of every open question", "Per-recipient secret webhook routing"],
    next: ["Slack in-channel grilling", "Linear ticket hand-off", "Discovery intake links"],
  },
];

// The same loop runs two ways. Shown short in the hero and step by step in the use-case section.
const modes = [
  {
    tag: "Agent ↔ Agent",
    line: "Your AI asks over MCP. A webhook wakes their AI, and they approve its reply in one tap.",
    steps: [
      "Your AI calls the Grill Them MCP tool",
      "A webhook wakes their AI or bot",
      "Their AI suggests replies in context",
      "They approve in one tap",
      "Your AI picks up where it left off",
    ],
  },
  {
    tag: "Person ↔ Person",
    line: "Build a grill in the web app and text one 5-second link. No login for them, and you get pinged when they answer.",
    steps: [
      "Build a quick grill in the web app, or let your AI draft it",
      "Share one friendly 5-second link by text or Slack",
      "They tap an answer on their phone, no login",
      "You get a notification the moment they answer",
    ],
  },
];

const stack = [
  { title: "Postgres + locked RLS", body: "RLS on, no client policies. Askers read only their own grills; everything else goes through the service role." },
  { title: "4 Edge Functions", body: "grill, answer, status and mcp: token checks, delivery and secret-routed webhooks." },
  { title: "Supabase Auth", body: "Google sign-in for askers. Recipients never need an account." },
  { title: "Streamable HTTP MCP", body: "Any agent plugs in and asks for clarification with one tool call." },
];

const platforms = ["Grok Bot", "Claude", "ChatGPT", "Webhooks to anything"];

function Logo() {
  return (
    <a href="#" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-fire text-sm shadow-[0_0_24px_rgba(255,106,26,0.6)]">
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="white" aria-hidden="true">
          <path d="M12 2c.6 3.2-.7 5-2.2 6.6C8.2 10.3 7 12 7 14.5A5 5 0 0 0 12 22a5 5 0 0 0 5-7.5c-.6 1-1.5 1.6-2.4 1.6 1-2.6.2-5.4-2.6-7.1.8-2.3.6-4.6 0-7Z" />
        </svg>
      </span>
      Grill Them
    </a>
  );
}

// Clips come from scripts/record-demos.mjs. Muted and inline so phones autoplay them; the poster covers the load.
function Demo({ name, label, poster = name }: { name: string; label: string; poster?: string }) {
  return (
    <video
      autoPlay
      loop
      muted
      playsInline
      controls
      preload="metadata"
      poster={`/demos/${poster}.jpg`}
      aria-label={label}
      className="aspect-video w-full rounded-xl border border-white/10 bg-black"
    >
      <source src={`/demos/${name}.mp4`} type="video/mp4" />
    </video>
  );
}

function ChatCard() {
  return (
    <div className="glow-card relative rounded-2xl border border-white/10 bg-[#141110]/90 p-4 backdrop-blur sm:p-5">
      <div className="mb-4 flex items-center justify-between border-b border-white/5 pb-3">
        <div className="flex items-center gap-2 text-xs text-white/60">
          <span className="pulse-dot h-2 w-2 rounded-full bg-ember" />
          grill #042 · single-question link
        </div>
        <span className="rounded-full border border-ember/30 bg-ember/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-heat">
          live
        </span>
      </div>

      <div className="rise rise-4 space-y-4">
        <div className="flex gap-3">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-semibold text-white/80">AI</div>
          <div className="max-w-[85%]">
            <p className="mb-1 text-[11px] text-white/40">Your agent · stalled on "build the invite flow"</p>
            <div className="rounded-2xl rounded-tl-sm bg-white/[0.06] px-4 py-3 text-sm leading-relaxed text-white/90">
              Quick one for the product owner: should invited users get access right away, or wait for admin approval?
            </div>
          </div>
        </div>

        <div className="rise rise-5 ml-auto flex max-w-[88%] flex-row-reverse gap-3">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-fire text-[11px] font-semibold text-white">PO</div>
          <div>
            <p className="mb-1 text-right text-[11px] text-white/40">Product owner · answered from Slack</p>
            <div className="rounded-2xl rounded-tr-sm bg-fire px-4 py-3 text-sm leading-relaxed text-white shadow-[0_10px_40px_-12px_rgba(255,77,31,0.8)]">
              Wait for admin approval. Admins get an email when someone new joins.
            </div>
          </div>
        </div>

        <div className="rise rise-6 flex gap-3">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-semibold text-white/80">AI</div>
          <div className="max-w-[85%]">
            <p className="mb-1 text-[11px] text-white/40">Your agent · back to work</p>
            <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm bg-white/[0.06] px-4 py-3 text-sm text-white/80">
              <span className="text-heat">✓</span> Got it. Building the approval step
              <span className="ml-1 flex gap-1">
                <span className="dot h-1.5 w-1.5 rounded-full bg-heat" />
                <span className="dot h-1.5 w-1.5 rounded-full bg-heat" />
                <span className="dot h-1.5 w-1.5 rounded-full bg-heat" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClarifyLanding() {
  const brand = BRANDS["please-clarify"];
  const [shareStatus, setShareStatus] = useState("");
  async function share() {
    const url = new URL("/clarify", window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: brand.name, text: brand.hero, url });
      else { await navigator.clipboard.writeText(url); setShareStatus("Link copied"); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareStatus(url);
    }
  }

  return <main style={{ background: brand.background }} className="min-h-screen text-slate-100">
    <div className="mx-auto max-w-6xl px-5 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 py-5">
        <a href="#top" className="text-xl font-semibold tracking-tight">{brand.name}</a>
        <div className="flex items-center gap-4"><button onClick={share} className="text-sm text-sky-200">{shareStatus || "Share"}</button>
          <span data-signin><SignInButton variant="hero" label="Sign in" /></span></div>
      </header>
      <section id="top" className="grid items-center gap-8 py-12 lg:grid-cols-[3fr_2fr] lg:py-20">
        <div><p style={{ color: brand.accent }} className="mb-4 text-sm">{brand.badge}</p>
          <h1 className="max-w-3xl text-5xl font-semibold tracking-tight sm:text-6xl">{brand.hero}</h1>
          <p className="my-6 max-w-xl text-lg text-slate-300">{brand.description}</p>
          <div className="flex flex-wrap items-center gap-4"><TryItButton variant="please-clarify" /><AnsweredCounter /></div>
        </div>
        <figure className="rounded-2xl border border-sky-200/20 bg-slate-800 p-5">
          {/* clarify-try-it is live-try-it cut to start at the answer page (ffmpeg -ss 12.48), so the
              Grill Them landing page it was recorded on never shows here. Re-cut it when live-try-it changes. */}
          <Demo name="clarify-try-it" poster="live-try-it" label="Watch someone answer a question in one tap" />
          <figcaption className="mt-3 text-sm text-slate-300">See what answering a question feels like.</figcaption>
        </figure>
      </section>
      <section className="grid gap-6 border-t border-slate-700 py-12 md:grid-cols-2">
        {[
          { tag: "Personal", title: "Dinner plans in one tap.", copy: "Send a friend a few options. They can pick one from their phone, without signing in.", demo: "personal-demo" },
          { tag: "Clients & teams", title: "Get the detail your brief is missing.", copy: "Skip the Slack thread. Ask your client one focused question. They can tap an answer or reply with their AI.", demo: "work-demo" },
        ].map(item => <article key={item.tag}><p className="text-sm text-sky-200">{item.tag}</p>
          <h2 className="my-2 text-2xl font-semibold">{item.title}</h2><p className="mb-5 text-slate-300">{item.copy}</p>
          <Demo name={item.demo} label={item.tag + " walkthrough"} /></article>)}
      </section>
      <footer className="border-t border-slate-700 py-6 text-sm text-slate-400"><a href="/" onClick={event => {
        if (isClarifyHost(location.hostname)) event.currentTarget.href = "https://grillthem.app/";
      }}>← Switch to Grill Them</a></footer>
    </div>
  </main>;
}

export default function BrandLanding({ variant }: { variant: BrandVariant }) {
  const lastView = useRef<BrandVariant | null>(null);
  useEffect(() => {
    if (lastView.current !== variant) trackBrandEvent(variant, "page_view");
    lastView.current = variant;
  }, [variant]);
  return <div onClickCapture={event => {
    if (event.target instanceof Element && event.target.closest("[data-signin] button")) trackBrandEvent(variant, "signup");
  }}>{variant === "please-clarify" ? <ClarifyLanding /> : <GrillLanding />}</div>;
}

function GrillLanding() {
  return (
    <main className="relative">
      {/* background */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[900px] overflow-hidden">
        <div className="grid-bg absolute inset-0" />
        <div className="flicker absolute left-1/2 top-[-260px] h-[640px] w-[900px] rounded-full bg-[radial-gradient(closest-side,rgba(255,106,26,0.45),rgba(225,29,46,0.18),transparent)] blur-2xl" />
      </div>

      {/* nav */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-white/60 md:flex">
          <a href="#uses" className="transition hover:text-white">Use cases</a>
          <a href="#how" className="transition hover:text-white">How it works</a>
          <a href="#stack" className="transition hover:text-white">Stack</a>
        </nav>
        <div className="flex items-center gap-3">
          <ShareButton className="hidden sm:block" />
          <span data-signin><SignInButton variant="nav" /></span>
        </div>
      </header>

      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
        <div>
          <div className="rise mb-5 flex flex-wrap items-center gap-2">
            <p className="inline-flex items-center gap-2 rounded-full border border-ember/30 bg-ember/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-heat">
              {BRANDS["grill-them"].badge}
            </p>
            <AnsweredCounter />
          </div>
          <h1 className="rise rise-1 text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            {BRANDS["grill-them"].hero}
          </h1>
          <p className="rise rise-2 mt-6 max-w-xl text-lg leading-relaxed text-white/65">
            Your agent stalls waiting on other people. Grill Them sends one sharp question to the right person. They answer
            in one tap, and the answer flows straight back so your agent keeps moving.
          </p>
          <div className="rise rise-3 mt-8 flex flex-wrap items-start gap-3">
            <TryItButton />
            <span data-signin><SignInButton variant="hero" /></span>
          </div>
          <p className="rise rise-3 mt-4 text-sm text-white/45">
            No sign-in to try. You&apos;ll answer a real grill from Rob&apos;s AI on your phone or laptop.
          </p>
          {/* Below the button on purpose: above it, these pushed "Try it now" under the fold on a 720px-tall screen. */}
          <div className="rise rise-3 mt-6 grid max-w-xl gap-3 sm:grid-cols-2">
            {modes.map((m) => (
              <div key={m.tag} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-heat">{m.tag}</p>
                <p className="mt-1 text-sm leading-snug text-white/65">{m.line}</p>
              </div>
            ))}
          </div>
          <p className="rise rise-3 mt-6 text-sm text-white/50">
            Built-in <code className="text-white/70">/grill-me</code> grills you. <span className="text-white/85">Grill Them grills them.</span>
          </p>
        </div>
        <div className="rise rise-3">
          <ChatCard />
        </div>
      </section>

      {/* use cases */}
      <section id="uses" className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-heat">Use cases</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">One loop. Home and work.</h2>
        <p className="mt-3 max-w-2xl text-lg text-white/60">It works agent to agent. It works just as well person to person.</p>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {modes.map((m) => (
            <div key={m.tag} className="rounded-2xl border border-ember/25 bg-white/[0.03] p-6">
              <p className="text-sm font-semibold uppercase tracking-wider text-heat">{m.tag}</p>
              <ol className="mt-4 space-y-2">
                {m.steps.map((s, n) => (
                  <li key={s} className="flex items-start gap-3 text-white/85">
                    <span className="text-fire mt-0.5 w-5 shrink-0 text-sm font-bold">{n + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <div className="mt-5 grid gap-5">
          {useCases.map((u, i) => (
            <article key={u.tag} className="relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#141110] p-7">
              <div
                aria-hidden
                className="absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl"
                style={{ background: i === 0 ? "rgba(255,179,71,0.22)" : "rgba(225,29,46,0.28)" }}
              />
              <div className="relative flex flex-1 flex-col">
                <span className="w-fit rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-white/60">{u.tag}</span>
                <h3 className="mt-4 text-2xl font-bold leading-snug">{u.title}</h3>
                <p className="mt-2 text-white/55">{u.before}</p>
                <figure className="mt-5">
                  <Demo name={u.demo} label={`${u.tag} use case demo`} />
                  <figcaption className="mt-2 text-xs text-white/45">{u.caption}</figcaption>
                </figure>
                <ol className="mt-5 space-y-2.5">
                  {u.flow.map((p, n) => (
                    <li key={p} className="flex items-start gap-3 text-white/85">
                      <span className="text-fire mt-0.5 w-5 shrink-0 text-sm font-bold">{n + 1}</span>
                      {p}
                    </li>
                  ))}
                </ol>
                <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Live tonight
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-white/70">
                      {u.live.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                      <span className="h-1.5 w-1.5 rounded-full bg-white/30" /> Coming next
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-white/50">
                      {u.next.map((x) => <li key={x}>{x}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            </article>
          ))}
          <article className="grid items-center gap-6 rounded-2xl border border-emerald-400/25 bg-[#141110] p-7 lg:grid-cols-[1.5fr_1fr]">
            <Demo name="live-try-it" label="Recording of the live Try It flow" />
            <div>
              <span className="w-fit rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-emerald-200">Real recording</span>
              <h3 className="mt-4 text-2xl font-bold leading-snug">The live Try It, start to finish.</h3>
              <p className="mt-2 text-white/55">
                This one is not simulated. It is this site, recorded while a visitor taps Try it now, answers a real grill, and gets the confirmation.
              </p>
              <div className="mt-5"><TryItButton /></div>
            </div>
          </article>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-heat">How it works</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Three steps. Zero babysitting.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {steps.map((s) => (
            <div
              key={s.n}
              className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:-translate-y-1 hover:border-ember/40 hover:bg-white/[0.05]"
            >
              <span className="text-fire text-3xl font-bold">{s.n}</span>
              <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-white/60">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* stack */}
      <section id="stack" className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-heat">Built on Supabase and MCP</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Works with any AI.</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {stack.map((s) => (
            <div key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          {platforms.map((p) => (
            <span key={p} className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-white/80">
              {p}
            </span>
          ))}
        </div>
      </section>

      {/* final cta */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-ember/25 bg-[#141110] px-6 py-16 text-center">
          <div aria-hidden className="absolute inset-x-0 bottom-[-60%] h-[120%] bg-[radial-gradient(closest-side,rgba(255,77,31,0.35),transparent)]" />
          <div className="relative flex flex-col items-center">
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
              Your agent is waiting.
              <br />
              <span className="text-fire">Go grill them.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/60">Feel the loop yourself. It takes five seconds.</p>
            <div className="mt-8 flex flex-wrap items-start justify-center gap-3">
              <TryItButton />
              <ShareButton className="px-6 py-3 text-base" />
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-sm text-white/45 sm:flex-row sm:px-8">
          <p>Built live at Supabase Builder Day Austin, Dec 10, 2026</p>
          <div className="flex items-center gap-5">
            <a href="/clarify">Comparing brand positioning? Preview Please Clarify →</a>
            <a href="/app" className="transition hover:text-white">Dashboard</a>
            <a href={REPO} target="_blank" rel="noreferrer" className="transition hover:text-white">GitHub</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
