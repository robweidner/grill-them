import { readSampleCookie, sampleMeta } from "@/lib/clarify/samples";

export type BrandVariant = "grill-them" | "please-clarify";
export interface BrandPillar { title: string; kicker?: string; body: string }
export interface BrandConfig {
  name: string;
  badge: string;
  hero: string;
  // Words at the end of the hero's first sentence that get the green italic accent.
  heroAccent?: string;
  description: string;
  // Browser tab, OpenGraph and Twitter title. Each brand names only itself here.
  metaTitle: string;
  accent: string;
  background: string;
  // Text in `backticks` renders as inline code on the landing page.
  before: { label: string; body: string };
  after: { label: string; body: string };
  pillars: [BrandPillar, BrandPillar, BrandPillar];
}

// Please Clarify's warm paper palette. globals.css mirrors these as Tailwind theme colors;
// this copy is for places CSS cannot reach, such as the social card and the browser theme color.
export const CLARIFY_PALETTE = {
  paper: "#FAF6EE", card: "#FFFDF8", oat: "#F3ECE0", ink: "#1F1B16", walnut: "#5C5347",
  hairline: "#E5DCCB", sage: "#2B5B4C", ochre: "#B86B22",
} as const;

export const BRANDS: Record<BrandVariant, BrandConfig> = {
  "grill-them": {
    name: "Grill Them",
    badge: "Asynchronous agentic clarification · Multiplayer grilling (planned) · Open core",
    hero: "Stop being the copy-paste bottleneck between two AIs.",
    description: "Your AI asks with your context. Planned: their AI drafts with theirs, and each of you approves in one tap. The answer returns to the agent that was waiting, and both inboxes update.",
    metaTitle: "Grill Them: Stop being the copy-paste bottleneck between two AIs.",
    background: "#141110", accent: "#ffb347",
    before: {
      label: "Human as middleware",
      body: "Claude asks you something only the client knows. You paste it into Slack. You wait. You paste the reply back into Claude.",
    },
    after: {
      label: "Multiplayer async clarification (planned)",
      body: "Your agent sends the question. Planned: their agent drafts the reply from their context, and they tap approve. Your agent continues. Your outbox shows it.",
    },
    pillars: [
      {
        title: "Asynchronous agentic clarification", kicker: "Ask while you're away",
        body: "Your agent sends the question when it stalls. They answer later. The agent that was waiting picks up the reply. You don't sit in the thread.",
      },
      {
        title: "Multiplayer grilling (planned)",
        body: "`/grill-me` interviews you. Today, Grill Them interviews the person who knows — with clickable options and an always-on 'Other' choice across every harness.",
      },
      {
        title: "Better questions in, better answers out",
        body: "Your AI has your context. Their AI has theirs. Each side approves in one tap (planned), and Inbox + Outbox show whose move it is.",
      },
    ],
  },
  "please-clarify": {
    name: "Please Clarify",
    badge: "A polite way to ask · Your client answers on their own time",
    hero: "The easiest question your client answers all week. No app, no account.",
    heroAccent: "all week.",
    description: "Ask your client one clear question with a few choices. They open a link and tap an answer. No app, no account. You both get a note when it's settled.",
    metaTitle: "Please Clarify | The easiest question your client answers all week",
    background: CLARIFY_PALETTE.paper, accent: CLARIFY_PALETTE.sage,
    before: {
      label: "Before",
      body: "You text. Then you send a longer email, then you call. Your client has to work out what you need from all three, and answers the wrong part. You ask again.",
    },
    after: {
      label: "After",
      body: "You send one link with the real question and a few choices. Your client taps one on their phone, whenever suits them. You both get a note. The thread never starts.",
    },
    pillars: [
      {
        title: "You ask clearly",
        body: "Say what's missing the way you'd say it out loud. Please Clarify turns it into a question your client can answer without a call. Usually that's one question. It can be up to five.",
      },
      {
        title: "Your client answers when it suits them",
        body: "The link opens on any phone, with no app and no account. They tap a choice, or pick Other and type their own.",
      },
      {
        title: "You both know it's settled",
        body: "A note goes to each of you, in the inbox you already check. There's no second place to watch.",
      },
    ],
  },
};

export function resolveBrand({ host, pathname, searchBrand }: {
  host?: string | null; pathname?: string; searchBrand?: string | null;
}): BrandVariant {
  return isClarifyHost(host) || pathname === "/clarify" || pathname?.startsWith("/clarify/") ||
    searchBrand === "clarify" || searchBrand === "please-clarify" ? "please-clarify" : "grill-them";
}

// pleaseclarify.* and its subdomains, with or without a port. A plain substring test would also match
// hosts that merely contain the word, such as a preview URL built from a branch name.
export function isClarifyHost(host?: string | null) {
  return /(^|\.)pleaseclarify\.[a-z0-9.-]+(:\d+)?$/i.test(host ?? "");
}

export const EVENT_TYPES = ["page_view", "try_it_start", "try_it_complete", "signup", "first_grill_sent", "post_answer_signup"] as const;
export type BrandEvent = typeof EVENT_TYPES[number];

let anonymousId: string | undefined;
// A Please Clarify event also records the sample the visitor was first given (`assigned`, from the sample
// cookie) and, for sample events, the sample on screen. Grill Them events send exactly what they did before.
export function trackBrandEvent(brand_variant: BrandVariant, event_type: BrandEvent, extra?: { sample?: string }) {
  if (typeof window === "undefined") return;
  try {
    anonymousId ??= localStorage.getItem("brand_session_id") || crypto.randomUUID();
    localStorage.setItem("brand_session_id", anonymousId);
  } catch { /* Storage may be unavailable in private browsing. */ }
  const assigned = brand_variant === "please-clarify" ? readSampleCookie(document.cookie) : undefined;
  const meta = brand_variant === "please-clarify" ? sampleMeta({ ...extra, assigned }) : {};
  void fetch("/api/events", {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brand_variant, event_type, session_id: anonymousId, ...(Object.keys(meta).length ? { meta } : {}) }),
  }).catch(() => {});
}
