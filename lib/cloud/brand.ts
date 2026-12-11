export type BrandVariant = "grill-them" | "please-clarify";
export interface BrandConfig {
  name: string;
  badge: string;
  hero: string;
  description: string;
  accent: string;
  background: string;
}

export const BRANDS: Record<BrandVariant, BrandConfig> = {
  "grill-them": {
    name: "Grill Them", badge: "Clarification as a service · Open Core",
    hero: "Your AI is about to guess. Grill them instead.",
    description: "Your agent can ask the right person over MCP. One tap sends the answer back, or a webhook wakes their AI.",
    background: "#141110", accent: "#ffb347",
  },
  "please-clarify": {
    name: "Please Clarify", badge: "Async clarification for teams & clients",
    hero: "One quick question. Five seconds. No meeting needed.",
    description: "Skip the intake form and the discovery call. Send one question your client or teammate can answer in a tap, on their own time.",
    background: "#101e2c", accent: "#a7f3d0",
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
