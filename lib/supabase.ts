import { createBrowserClient } from "@supabase/ssr";

// Publishable key is public by design. Env vars win, fallbacks keep the demo working.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zllvbbqyylomeqqpyllu.supabase.co";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_XiP92jE4D0hj5qMeZ9zB7Q_x3DFiFDA";
export const SITE = "https://grill-them.vercel.app";

export function supabaseBrowser() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}
