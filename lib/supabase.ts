import { createBrowserClient } from "@supabase/ssr";

// Publishable key is public by design. Env vars win, fallbacks keep the demo working.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zllvbbqyylomeqqpyllu.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_XiP92jE4D0hj5qMeZ9zB7Q_x3DFiFDA";
// Keep the user on whichever domain they started on: grillthem.app or pleaseclarify.com.
export const SITE = (origin: string) => ((process.env.NODE_ENV === "development" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) || /^https:\/\/(www\.)?(grillthem\.app|pleaseclarify\.com)$/.test(origin) ? origin : "https://grillthem.app");

export function supabaseBrowser() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}

// "rob.weidner@x.com" -> "Rob". Plain names pass through unchanged.
export function displayName(raw: string | null | undefined, fallback = "Someone"): string {
  const s = (raw ?? "").trim();
  if (!s) return fallback;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s;
  const first = s.split("@")[0].split(/[._+-]/).find(Boolean) ?? "";
  return first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : fallback;
}
