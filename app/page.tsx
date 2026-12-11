import SignInButton from "@/components/SignInButton";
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
    body: "They get a secure single-question link, or a ping in the channel they already use: Slack, Grok Bot, or email.",
  },
  {
    n: "03",
    title: "The answer flows back",
    body: "Their answer goes straight back to your agent. No polling, no babysitting.",
  },
];

const sizes = [
  {
    tag: "Personal",
    via: "via Grok Bot",
    body: "Grilling between people.",
    points: [
      "A contact book of the people you grill",
      "Pre-built questions plus one AI clarifying question",
      "A confirm step before anything is sent",
      "A webhook wakes their Grok Bot",
    ],
  },
  {
    tag: "Work",
    via: "via Slack",
    body: "Grilling a feature request into shape.",
    points: [
      "A feature request lands in the channel",
      "Clarifying questions go out in-channel",
      "Answers collected where the team already talks",
      "Ends as a clean Linear ticket",
    ],
  },
];

const stack = [
  { title: "Supabase Postgres", body: "Row-level security keeps every question and answer scoped to the right people." },
  { title: "Edge Functions", body: "Host the MCP tools and handle delivery and replies." },
  { title: "Supabase Auth", body: "Sign-in for the people on both sides of a grill." },
  { title: "MCP", body: "Any agent can plug in and ask for clarification the same way." },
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

export default function Home() {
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
          <a href="#how" className="transition hover:text-white">How it works</a>
          <a href="#sizes" className="transition hover:text-white">Grill sizes</a>
          <a href="#stack" className="transition hover:text-white">Stack</a>
          <a href="#pricing" className="transition hover:text-white">Pricing</a>
        </nav>
        <div className="flex items-center gap-3">
          <a
            href={REPO}
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium transition hover:border-ember/50 hover:bg-white/10 sm:block"
          >
            GitHub
          </a>
          <SignInButton variant="nav" />
        </div>
      </header>

      {/* hero */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
        <div>
          <p className="rise mb-5 inline-flex items-center gap-2 rounded-full border border-ember/30 bg-ember/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-heat">
            Clarification as a service
          </p>
          <h1 className="rise rise-1 text-5xl font-bold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            Stop waiting
            <br />
            on answers.
            <br />
            <span className="text-fire">Grill them.</span>
          </h1>
          <p className="rise rise-2 mt-6 max-w-xl text-lg leading-relaxed text-white/65">
            Clarification is the biggest bottleneck in agentic building. Your agent stalls waiting for answers from other
            people. Grill Them sends the right questions to the right person, collects answers, and keeps your agent moving.
          </p>
          <div className="rise rise-3 mt-8 flex flex-wrap items-center gap-3">
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              className="bg-fire rounded-full px-6 py-3 text-base font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110"
            >
              Get grilled
            </a>
            <SignInButton variant="hero" />
            <a
              href="#how"
              className="rounded-full border border-white/15 px-6 py-3 text-base font-medium text-white/85 transition hover:border-white/30 hover:bg-white/5"
            >
              See how it works
            </a>
          </div>
          <p className="rise rise-3 mt-6 text-sm text-white/50">
            Built-in grill-me covers you. <span className="text-white/85">Grill Them covers them.</span>
          </p>
        </div>
        <div className="rise rise-3">
          <ChatCard />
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

      {/* grill sizes */}
      <section id="sizes" className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-heat">Grill sizes</p>
        <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Pick your heat.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {sizes.map((g, i) => (
            <div key={g.tag} className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#141110] p-7">
              <div
                aria-hidden
                className="absolute -right-16 -top-16 h-48 w-48 rounded-full blur-3xl"
                style={{ background: i === 0 ? "rgba(255,179,71,0.22)" : "rgba(225,29,46,0.28)" }}
              />
              <div className="relative">
                <div className="flex items-baseline gap-3">
                  <h3 className="text-2xl font-bold">{g.tag}</h3>
                  <span className="text-sm text-white/45">{g.via}</span>
                </div>
                <p className="mt-2 text-white/60">{g.body}</p>
                <ul className="mt-5 space-y-2.5">
                  {g.points.map((p) => (
                    <li key={p} className="flex items-start gap-3 text-white/80">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ember" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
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

      {/* pricing */}
      <section id="pricing" className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-heat">Pricing</p>
          <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/50">planned</span>
        </div>
        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Two ways to grill.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
            <h3 className="text-lg font-semibold text-white/85">Bring your own keys</h3>
            <p className="mt-3 text-5xl font-bold">
              $10<span className="text-lg font-medium text-white/45">/mo</span>
            </p>
            <p className="mt-3 text-white/55">Planned pricing for teams that bring their own model keys.</p>
          </div>
          <div className="glow-card rounded-2xl border border-ember/30 bg-[#141110] p-7">
            <h3 className="text-lg font-semibold text-heat">On-platform</h3>
            <p className="mt-3 text-5xl font-bold">
              $50<span className="text-lg font-medium text-white/45">/mo</span>
            </p>
            <p className="mt-3 text-white/55">Planned pricing with everything handled on the platform.</p>
          </div>
        </div>
      </section>

      {/* final cta */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-ember/25 bg-[#141110] px-6 py-16 text-center">
          <div aria-hidden className="absolute inset-x-0 bottom-[-60%] h-[120%] bg-[radial-gradient(closest-side,rgba(255,77,31,0.35),transparent)]" />
          <div className="relative">
            <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
              Your agent is waiting.
              <br />
              <span className="text-fire">Go grill them.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/60">
              Built-in grill-me covers you. Grill Them covers them.
            </p>
            <a
              href={REPO}
              target="_blank"
              rel="noreferrer"
              className="bg-fire mt-8 inline-block rounded-full px-7 py-3.5 text-base font-semibold text-white shadow-[0_12px_40px_-10px_rgba(255,77,31,0.9)] transition hover:brightness-110"
            >
              Get grilled
            </a>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-sm text-white/45 sm:flex-row sm:px-8">
          <p>Built live at Supabase Builder Day Austin, Dec 10, 2026</p>
          <a href={REPO} target="_blank" rel="noreferrer" className="transition hover:text-white">
            github.com/robweidner/grill-them
          </a>
        </div>
      </footer>
    </main>
  );
}
