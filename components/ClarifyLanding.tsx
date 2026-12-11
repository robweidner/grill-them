"use client";
import { useState } from "react";
import { BRANDS, isClarifyHost } from "@/lib/cloud/brand";
import SignInButton from "@/components/SignInButton";
import TryItButton from "@/components/TryItButton";
import AnsweredCounter from "@/components/AnsweredCounter";

// Please Clarify is the hosted product for people who do not live in a terminal. This file must not
// name the open-source core anywhere except the one small footer link at the bottom.
const brand = BRANDS["please-clarify"];

type Sample = { tab: string; from: string; question: string; options: string[]; pick: number };

const professionals: Sample[] = [
  { tab: "Architects", from: "Maya, your architect", question: "Which finish should we spec for the kitchen counters?", options: ["Honed quartz", "Soapstone", "Butcher block"], pick: 0 },
  { tab: "Doctors", from: "Dr. Okafor's office", question: "Which follow-up time works best for you?", options: ["Tuesday at 9:30 am", "Thursday at 2:00 pm", "Friday at 11:15 am"], pick: 1 },
  { tab: "Consultants", from: "Priya, your consultant", question: "Who signs off on the rollout plan?", options: ["I do", "Our COO", "The whole leadership team"], pick: 1 },
  { tab: "Accountants", from: "Ben, your accountant", question: "Did you work from a home office this year?", options: ["Yes, all year", "Part of the year", "No"], pick: 0 },
];

const family: Sample[] = [
  { tab: "Dinner plans", from: "Sam", question: "Mom's birthday dinner. Which night works?", options: ["Friday at 6:30", "Saturday at 7:00", "Sunday lunch"], pick: 1 },
  { tab: "Holiday gifts", from: "Aunt Jo", question: "What would Leo like most this year?", options: ["Something cozy", "Something useful", "A small splurge"], pick: 0 },
  { tab: "Travel details", from: "Dad", question: "When do you land on the 23rd?", options: ["Morning", "Afternoon", "Evening"], pick: 2 },
];

const channels = [
  { name: "Web link", note: "No app, no login. Opens on any phone.", live: true },
  { name: "iMessage", note: "Through Photon.", live: false },
  { name: "WhatsApp", note: "Answer inside the chat.", live: false },
  { name: "Email", note: "Reply from the inbox.", live: false },
  { name: "Phone contacts", note: "Choose them from your contacts.", live: false },
];

const label = "text-xs font-semibold uppercase tracking-[0.16em]";

function Mark() {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7" aria-hidden="true">
      <path d="M6 18a8 8 0 0 1 16 0Z" className="fill-ochre" />
      <rect x="3" y="20" width="22" height="2.2" rx="1.1" className="fill-sage" />
    </svg>
  );
}

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3.5 8.5 3 3 6-7" />
    </svg>
  );
}

// A paper version of the answer page. The choices are real buttons, so a visitor can feel the one tap.
function QuestionCard({ sample }: { sample: Sample }) {
  const [pick, setPick] = useState(sample.pick);
  return (
    <div className="rounded-[1.75rem] border border-hairline bg-card p-6 shadow-[0_30px_60px_-45px_rgba(31,27,22,0.45)] sm:p-8">
      <p className="text-sm text-walnut">From {sample.from}</p>
      <p className="mt-3 font-display text-2xl leading-snug text-ink sm:text-[1.7rem]">{sample.question}</p>
      <div className="mt-6 grid gap-2.5">
        {sample.options.map((option, i) => {
          const on = i === pick;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              onClick={() => setPick(i)}
              className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-base transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage ${on ? "border-sage bg-sage text-card" : "border-hairline bg-paper text-ink hover:border-sage/50"}`}
            >
              {option}
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-card/70" : "border-hairline"}`}>
                {on && <Check className="h-3 w-3" />}
              </span>
            </button>
          );
        })}
        <div className="rounded-2xl border border-dashed border-hairline px-4 py-3 text-base text-walnut">Other…</div>
      </div>
      <p className="mt-6 flex items-start gap-2.5 border-t border-hairline pt-5 text-sm text-walnut" aria-live="polite">
        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sage/10 text-sage"><Check className="h-3 w-3" /></span>
        <span><span className="font-semibold text-ink">Settled: {sample.options[pick]}.</span> You both get a note.</span>
      </p>
    </div>
  );
}

function Showcase({ tag, title, copy, samples, flip = false }: { tag: string; title: string; copy: string; samples: Sample[]; flip?: boolean }) {
  const [active, setActive] = useState(0);
  return (
    <article className="grid items-center gap-10 py-14 lg:grid-cols-2 lg:gap-16">
      <div className={flip ? "lg:order-2" : ""}>
        <p className={`${label} text-ochre-deep`}>{tag}</p>
        <h3 className="mt-4 font-display text-3xl leading-tight tracking-[-0.01em] text-ink sm:text-4xl">{title}</h3>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-walnut">{copy}</p>
        <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label={`${tag} examples`}>
          {samples.map((s, i) => (
            <button
              key={s.tab}
              type="button"
              aria-pressed={i === active}
              onClick={() => setActive(i)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage ${i === active ? "border-ink bg-ink text-paper" : "border-hairline bg-card text-walnut hover:border-sage/50 hover:text-ink"}`}
            >
              {s.tab}
            </button>
          ))}
        </div>
      </div>
      {/* The key resets the tapped choice when the example changes. */}
      <QuestionCard key={samples[active].tab} sample={samples[active]} />
    </article>
  );
}

function Trail({ steps, tone }: { steps: string[]; tone: "before" | "after" }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="text-walnut/60">→</span>}
          <span className={`rounded-full border px-3 py-1 ${tone === "after" ? "border-sage/30 bg-sage/10 font-medium text-sage" : "border-hairline bg-paper text-walnut"}`}>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export default function ClarifyLanding() {
  const [shareStatus, setShareStatus] = useState("");
  // The second sentence of the headline gets the quiet italic accent.
  const [lead, ...rest] = brand.hero.split(/(?<=\.)\s/);

  async function share() {
    const url = new URL(isClarifyHost(window.location.host) ? "/" : "/clarify", window.location.origin).href;
    try {
      if (navigator.share) await navigator.share({ title: brand.name, text: brand.hero, url });
      else { await navigator.clipboard.writeText(url); setShareStatus("Link copied"); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setShareStatus(url);
    }
  }

  return (
    <main className="relative min-h-screen bg-paper text-ink selection:bg-sage/20">
      <div aria-hidden className="sunlit pointer-events-none absolute inset-x-0 top-0 h-[720px]" />
      <div className="relative mx-auto max-w-6xl px-5 sm:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3 py-5">
          <a href="#top" className="flex items-center gap-2.5 font-display text-2xl tracking-[-0.01em] text-ink">
            <Mark />
            {brand.name}
          </a>
          <div className="flex items-center gap-5">
            <button type="button" onClick={share} className="text-sm font-medium text-walnut underline-offset-4 transition hover:text-ink hover:underline">
              {shareStatus || "Share"}
            </button>
            <span data-signin><SignInButton variant="nav" theme="light" label="Sign in" /></span>
          </div>
        </header>

        <section id="top" className="grid items-center gap-12 pb-20 pt-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24 lg:pt-12">
          <div>
            <p className="inline-flex items-center gap-2.5 rounded-[1.1rem] border border-hairline bg-card px-3.5 py-1.5 text-sm text-walnut sm:rounded-full">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-sage" />
              {brand.badge}
            </p>
            <h1 className="mt-6 font-display text-[2.6rem] font-medium leading-[1.04] tracking-[-0.02em] text-ink sm:text-5xl lg:text-[3.4rem]">
              {lead}{rest.length > 0 && <> <em className="text-sage">{rest.join(" ")}</em></>}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-walnut">{brand.description}</p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <TryItButton variant="please-clarify" theme="light" />
              <AnsweredCounter theme="light" label="questions answered" />
            </div>
            <p className="mt-4 text-sm text-walnut">No sign-in to try. You answer one sample question on your phone or laptop.</p>
          </div>
          <figure className="rounded-[1.75rem] border border-hairline bg-card p-3 shadow-[0_40px_80px_-50px_rgba(31,27,22,0.5)]">
            {/* clarify-try-it is the live Try It recording cut to start at the answer page (ffmpeg -ss 12.48),
                so no other product's landing page shows here. Re-cut it when the source recording changes. */}
            <video
              autoPlay loop muted playsInline controls preload="metadata"
              poster="/demos/live-try-it.jpg"
              aria-label="Watch someone answer a question in one tap"
              className="aspect-video w-full rounded-[1.25rem] bg-ink"
            >
              <source src="/demos/clarify-try-it.mp4" type="video/mp4" />
            </video>
            <figcaption className="px-2 pb-1 pt-3 text-sm text-walnut">What answering looks like: one question, one tap.</figcaption>
          </figure>
        </section>

        <section className="border-t border-hairline py-16 lg:py-20" aria-labelledby="before-after">
          <p className={`${label} text-ochre-deep`}>Before and after</p>
          <h2 id="before-after" className="mt-4 max-w-2xl text-balance font-display text-4xl leading-tight tracking-[-0.015em] text-ink sm:text-5xl">The thread never starts.</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="flex flex-col rounded-[1.75rem] border border-hairline bg-oat p-7 sm:p-9">
              <p className={`${label} text-walnut`}>{brand.before.label}</p>
              <p className="mt-5 flex-1 font-display text-2xl leading-snug text-ink/80 sm:text-[1.7rem]">{brand.before.body}</p>
              <div className="mt-8"><Trail tone="before" steps={["A text", "A longer email", "A call", "Ask again"]} /></div>
            </div>
            <div className="flex flex-col rounded-[1.75rem] border border-sage/30 bg-card p-7 shadow-[0_30px_60px_-45px_rgba(43,91,76,0.5)] sm:p-9">
              <p className={`${label} text-sage`}>{brand.after.label}</p>
              <p className="mt-5 flex-1 font-display text-2xl leading-snug text-ink sm:text-[1.7rem]">{brand.after.body}</p>
              <div className="mt-8"><Trail tone="after" steps={["One link", "One tap", "A note for you both"]} /></div>
            </div>
          </div>

          <ol className="mt-16 grid gap-10 md:grid-cols-3 md:gap-8">
            {brand.pillars.map((pillar, i) => (
              <li key={pillar.title} className="border-t border-hairline pt-6">
                <span className="font-display text-4xl italic text-ochre" aria-hidden>{i + 1}</span>
                <h3 className="mt-3 font-display text-2xl tracking-[-0.01em] text-ink">{pillar.title}</h3>
                <p className="mt-3 leading-relaxed text-walnut">{pillar.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-hairline pt-16 lg:pt-20" aria-labelledby="built-for">
          <p className={`${label} text-ochre-deep`}>Who it helps</p>
          <h2 id="built-for" className="mt-4 max-w-2xl text-balance font-display text-4xl leading-tight tracking-[-0.015em] text-ink sm:text-5xl">Built for real life and client work.</h2>
          <div className="divide-y divide-hairline">
            <Showcase
              tag="Professionals"
              title="One warm link instead of the intake form."
              copy="Architects, doctors, consultants and accountants replace intake forms, email chains and phone tag with one 5-second link."
              samples={professionals}
            />
            <Showcase
              flip
              tag="Everyday life and family"
              title="Zero homework for the people you love."
              copy="Dinner plans, holiday gifts, travel details. They tap a choice and get on with their day."
              samples={family}
            />
          </div>
        </section>

        <section className="border-t border-hairline py-16 lg:py-20" aria-labelledby="channels">
          <p className={`${label} text-ochre-deep`}>Where it meets people</p>
          <h2 id="channels" className="mt-4 max-w-2xl text-balance font-display text-4xl leading-tight tracking-[-0.015em] text-ink sm:text-5xl">A web link today. Their favorite inbox next.</h2>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {channels.map((c) => (
              <li key={c.name} className={`rounded-3xl border p-5 ${c.live ? "border-sage/30 bg-card" : "border-hairline bg-oat/60"}`}>
                <p className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${c.live ? "text-sage" : "text-walnut"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${c.live ? "bg-sage" : "bg-walnut/40"}`} />
                  {c.live ? "Live now" : "Coming next"}
                </p>
                <p className="mt-3 font-display text-xl text-ink">{c.name}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-walnut">{c.note}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="pb-20">
          <div className="rounded-[2rem] border border-hairline bg-oat px-6 py-16 text-center sm:px-12">
            <h2 className="mx-auto max-w-2xl text-balance font-display text-4xl leading-tight tracking-[-0.015em] text-ink sm:text-5xl">
              Ask once. <em className="text-sage">They answer when they can.</em>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-lg text-walnut">See it from their side first. It takes five seconds.</p>
            <div className="mt-8 flex flex-wrap items-start justify-center gap-3">
              <TryItButton variant="please-clarify" theme="light" />
              <span data-signin><SignInButton variant="hero" theme="light" label="Sign in to ask your own" /></span>
            </div>
          </div>
        </section>

        <footer className="flex flex-col items-start justify-between gap-3 border-t border-hairline py-7 text-sm text-walnut sm:flex-row sm:items-center">
          <p>{brand.name} · Calm async clarification</p>
          {/* On pleaseclarify.* the open-source core lives on another domain. */}
          <a href="/" className="text-xs underline-offset-4 hover:underline" onClick={(event) => {
            if (isClarifyHost(window.location.host)) event.currentTarget.href = "https://grillthem.app/";
          }}>← Open-source developer core: Grill Them</a>
        </footer>
      </div>
    </main>
  );
}
