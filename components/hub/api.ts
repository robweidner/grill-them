"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { supabaseBrowser } from "@/lib/supabase";
import type { BadgeTone } from "@/components/hub/ui";

export type Sb = ReturnType<typeof supabaseBrowser>;

// GET /api/buddies row. The webhook secret never leaves the server: only has_webhook_secret does.
export type Buddy = {
  id: string; display_name: string; slug: string; channel_type: "account" | "webhook" | "link";
  email: string | null; linked_user_id: string | null; webhook_url: string | null;
  status: "connected" | "invited"; created_at: string;
  has_webhook_secret?: boolean; has_legacy_webhook?: boolean;
};
export type ApiKey = { id: string; name: string; key_prefix: string; last_used_at: string | null; created_at: string };
export type Prefs = { email_on_answer: boolean; email_on_incoming: boolean; notify_email: string | null };

export class HubError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message); }
}

function explain(status: number, code: string): string {
  if (status === 401) return "Your session ended. Sign in again.";
  if (status === 404) return "That item no longer exists. Refresh and try again.";
  if (status === 400) return "Some of that could not be accepted. Check the fields and try again.";
  if (status >= 500) return "The server is busy. Try again in a moment.";
  return code ? `Request failed (${code}).` : `Request failed (${status}).`;
}

// Calls one of the app's own /api routes as the signed-in user (Bearer Supabase JWT).
export async function hubFetch<T>(sb: Sb, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new HubError(explain(401, ""), 401, "unauthorized");
  let r: Response;
  try {
    r = await fetch(path, {
      method: init.method ?? "GET",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(init.body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new HubError("Couldn't reach the server. Check your connection and try again.", 0, "network");
  }
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok || !j) {
    const code = j && typeof j.error === "string" ? j.error : "";
    throw new HubError(explain(r.status, code), r.status, code);
  }
  return j;
}

export const messageOf = (x: unknown, fallback = "Something went wrong.") => (x instanceof Error && x.message ? x.message : fallback);

export type BuddyBadge = {
  icon: string;
  // "Grok Bot / Webhook": the long channel name for the Buddies list.
  channel: string;
  status: string;
  tone: BadgeTone;
  // "Connected · Grok Bot": the one-line badge on a builder chip.
  chip: string;
  // True when a grill reaches them without you pasting a link anywhere.
  delivers: "bot" | "inbox" | "email" | null;
};

export function buddyBadge(b: Buddy): BuddyBadge {
  const invited = b.status === "invited";
  const status = invited ? "Invited" : "Connected";
  const tone = invited ? "wait" : "ok";
  const bot = b.channel_type === "webhook" || b.has_legacy_webhook;
  const channel = b.channel_type === "webhook" ? "Grok Bot / Webhook"
    : b.channel_type === "link" ? "Link" : b.linked_user_id ? "Account / Inbox" : b.email ? "Account / Email" : "Account";
  const delivers = bot ? "bot" : b.linked_user_id ? "inbox" : b.email ? "email" : null;
  return {
    icon: bot ? "🤖" : delivers === "inbox" ? "📥" : delivers === "email" ? "✉️" : "🔗",
    channel: b.has_legacy_webhook && b.channel_type !== "webhook" ? `${channel} + Webhook` : channel,
    status, tone, chip: `${status} · ${bot ? "Grok Bot" : channel}`, delivers,
  };
}

export type BuddiesState = { buddies: Buddy[]; state: "loading" | "ready" | "error"; error: string; reload: () => Promise<void> };

// The signed-in user's Grilling Buddies, shared by the builder chips and the Buddies tab.
export function useBuddies(sb: Sb): BuddiesState {
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [state, setState] = useState<BuddiesState["state"]>("loading");
  const [error, setError] = useState("");
  const ticket = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++ticket.current;
    try {
      const j = await hubFetch<{ buddies: Buddy[] }>(sb, "/api/buddies");
      if (mine !== ticket.current) return;
      const rows = Array.isArray(j.buddies) ? j.buddies : [];
      setBuddies([...rows].sort((a, b) => a.display_name.localeCompare(b.display_name)));
      setError(""); setState("ready");
    } catch (x) {
      if (mine !== ticket.current) return;
      setError(messageOf(x, "Could not load your buddies.")); setState("error");
    }
  }, [sb]);

  useEffect(() => { void reload(); }, [reload]);
  return { buddies, state, error, reload };
}
