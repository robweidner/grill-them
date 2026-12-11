export type BrandVariant = "grill-them" | "please-clarify";
export interface BrandPillar { title: string; kicker?: string; body: string }
export interface BrandConfig {
  name: string;
  badge: string;
  hero: string;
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
    badge: "Asynchronous agentic clarification · Multiplayer grilling · Open core",
    hero: "Stop being the copy-paste bottleneck between two AIs.",
    description: "Your AI asks with your context. Their AI drafts with theirs. Each of you approves in one tap. The answer returns to the agent that was waiting, and both inboxes update.",
    metaTitle: "Grill Them: Stop being the copy-paste bottleneck between two AIs.",
    background: "#141110", accent: "#ffb347",
    before: {
      label: "Human as middleware",
      body: "Claude asks you something only the client knows. You paste it into Slack. You wait. You paste the reply back into Claude.",
    },
    after: {
      label: "Multiplayer async clarification",
      body: "Your agent sends the question. Their agent drafts the reply from their context. They tap approve. Your agent continues. Your outbox shows it.",
    },
    pillars: [
      {
        title: "Asynchronous agentic clarification", kicker: "Ask while you're away",
        body: "Your agent sends the question when it stalls. They answer later. The agent that was waiting picks up the reply. You don't sit in the thread.",
      },
      {
        title: "Multiplayer grilling",
        body: "`/grill-me` interviews you. Grill Them interviews the person who knows — with clickable options and an always-on 'Other' choice across every harness.",
      },
      {
        title: "Better questions in, better answers out",
        body: "Your AI has your context. Their AI has theirs. Each side approves in one tap, and Inbox + Outbox show whose move it is.",
      },
    ],
  },
  "please-clarify": {
    name: "Please Clarify",
    badge: "Calm async clarification · Answer on your own time",
    hero: "One question they can answer in a tap. No app, no account.",
    description: "Your assistant helps you ask one clear question. They tap an answer from the link. If they want, their assistant can draft the reply, and they approve it before it sends. You both get a note when it's settled.",
    metaTitle: "Please Clarify | One question they can answer in a tap. No app, no account.",
    background: CLARIFY_PALETTE.paper, accent: CLARIFY_PALETTE.sage,
    before: {
      label: "Before",
      body: "You send a text, then a longer email, then you call. They answer the wrong part. You ask again.",
    },
    after: {
      label: "After",
      body: "You send one link with the real question and a few choices. They tap one on their phone. You both get a note. The thread never starts.",
    },
    pillars: [
      {
        title: "A clearer question",
        body: "Say what's missing the way you'd say it out loud. Your assistant writes 1–5 clear questions a person can answer without a call.",
      },
      {
        title: "A reply from the link",
        body: "Opens on any phone — no app and no account. Tap a choice or type 'Other'. If they use an assistant, it drafts the reply and they approve before it sends.",
      },
      {
        title: "A note when it's settled",
        body: "The note lands in the inbox you already check. Same for them. No second place to watch.",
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
export function trackBrandEvent(brand_variant: BrandVariant, event_type: BrandEvent) {
  if (typeof window === "undefined") return;
  try {
    anonymousId ??= localStorage.getItem("brand_session_id") || crypto.randomUUID();
    localStorage.setItem("brand_session_id", anonymousId);
  } catch { /* Storage may be unavailable in private browsing. */ }
  void fetch("/api/events", {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ brand_variant, event_type, session_id: anonymousId }),
  }).catch(() => {});
}
