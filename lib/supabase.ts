import { createBrowserClient } from "@supabase/ssr";

// Publishable key is public by design. Env vars win, fallbacks keep the demo working.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zllvbbqyylomeqqpyllu.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_XiP92jE4D0hj5qMeZ9zB7Q_x3DFiFDA";
// Keep the user on whichever domain they started on.
export const SITE = (origin: string) => (/^https:\/\/(grillthem\.app|www\.grillthem\.app|grill-them\.vercel\.app)$/.test(origin) ? origin : "https://grillthem.app");

export function supabaseBrowser() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
