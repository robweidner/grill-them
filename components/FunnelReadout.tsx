"use client";
import { useEffect, useState } from "react";
import SignInButton from "@/components/SignInButton";
import { supabaseBrowser } from "@/lib/supabase";
import { BRANDS, EVENT_TYPES, type BrandEvent, type BrandVariant } from "@/lib/cloud/brand";

type Row = { brand_variant: BrandVariant; event_type: BrandEvent; event_count: number };
const labels: Record<BrandEvent, string> = {
  page_view: "Landing views", try_it_start: "Demo starts", try_it_complete: "Demo completions",
  signup: "Sign-in clicks", first_grill_sent: "First question sent", post_answer_signup: "Post-answer signups",
};
const variants: BrandVariant[] = ["grill-them", "please-clarify"];
// Events that something sends today. The others have no sender yet, so a zero there means "not measured",
// not "nobody converted". Add an event here when you wire it up.
// Tracked per brand: only the Please Clarify sample sends try_it_complete and post_answer_signup.
const tracked: Record<BrandVariant, BrandEvent[]> = {
  "grill-them": ["page_view", "try_it_start", "signup"],
  "please-clarify": ["page_view", "try_it_start", "try_it_complete", "signup", "post_answer_signup"],
};
export function isTracked(brand: BrandVariant, event: BrandEvent) {
  return tracked[brand].includes(event);
}

export default function FunnelReadout() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "signin" | "error">("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    let currentToken: string | undefined;
    const { data } = supabaseBrowser().auth.onAuthStateChange((_event, session) => {
      clearTimeout(timer);
      const token = session?.access_token;
      currentToken = token;
      if (!token) { setStatus("signin"); return; }
      async function read() {
        try {
          const res = await fetch("/api/events", { signal, cache: "no-store", headers: { Authorization: "Bearer " + token } });
          if (signal.aborted || token !== currentToken) return;
          if (res.status === 401) { setStatus("signin"); return; }
          if (!res.ok) throw Error();
          const result = await res.json();
          if (signal.aborted || token !== currentToken) return;
          setRows(Array.isArray(result?.stats) ? result.stats : []); setStatus("ready");
        } catch {
          if (signal.aborted || token !== currentToken) return;
          setStatus("error");
        }
        timer = setTimeout(read, 30000);
      }
      void read();
    });
    return () => { controller.abort(); clearTimeout(timer); data.subscription.unsubscribe(); };
  }, [retry]);

  return <main className="mx-auto max-w-4xl px-5 py-16">
    <h1 className="text-3xl font-semibold">Brand funnel</h1>
    <p className="my-4 text-white/65">Last 30 days. Percentages compare event counts with landing views for each brand. Repeat visits and clicks count separately.</p>
    {status === "loading" && <p>Loading funnel…</p>}
    {status === "signin" && <><p className="mb-4">Sign in with Google, then reopen this page to view the funnel.</p><SignInButton variant="hero" /></>}
    {status === "error" && <button onClick={() => { setStatus("loading"); setRetry(n => n + 1); }}>Couldn’t load the funnel. Try again</button>}
    {status === "ready" && <div className="overflow-x-auto"><table className="w-full text-left tabular-nums">
      <thead><tr><th className="py-4">Event</th>{variants.map(v => <th className="px-2 text-right" key={v}>{BRANDS[v].name}</th>)}</tr></thead>
      <tbody>{EVENT_TYPES.map(event => <tr key={event} className="border-t border-white/15">
        <th scope="row" className="py-4 font-medium">{labels[event]}</th>
        {variants.map(v => {
          const count = Number(rows.find(row => row.brand_variant === v && row.event_type === event)?.event_count ?? 0);
          const views = Number(rows.find(row => row.brand_variant === v && row.event_type === "page_view")?.event_count ?? 0);
          if (!count && !isTracked(v, event)) return <td key={v} className="px-2 text-right text-white/50">not tracked yet</td>;
          return <td key={v} className="px-2 text-right">{count.toLocaleString()} <small className="text-white/60">({views ? (100 * count / views).toFixed(1) + "%" : "n/a"})</small></td>;
        })}
      </tr>)}</tbody>
    </table></div>}
  </main>;
}
