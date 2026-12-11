"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";

export default function SignInButton({ variant = "nav" }: { variant?: "nav" | "hero" }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    supabaseBrowser().auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  const base =
    variant === "hero"
      ? "rounded-full border border-white/15 px-6 py-3 text-base font-medium text-white/85 transition hover:border-white/30 hover:bg-white/5"
      : "rounded-full bg-fire px-4 py-2 text-sm font-semibold text-white shadow-[0_0_24px_rgba(255,106,26,0.35)] transition hover:brightness-110";

  if (signedIn) return <a href="/app" className={base}>Open app</a>;

  async function signIn() {
    await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: "https://grill-them.vercel.app/auth/callback" },
    });
  }
  return (
    <button type="button" onClick={signIn} className={base}>
      Sign in with Google
    </button>
  );
}
