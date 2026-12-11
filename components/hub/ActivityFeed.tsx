"use client";
import { useCallback, useEffect, useState } from "react";
import type { Sb } from "@/components/hub/api";

type Event = { id: number; grill_id: string; event: string; at: string };

// The last few database events on this user's grills, pushed live by Supabase Realtime.
export default function ActivityFeed({ sb, userId }: { sb: Sb; userId: string }) {
  const [events, setEvents] = useState<Event[]>([]);

  const load = useCallback(async () => {
    const { data } = await sb.from("grill_events").select("id,grill_id,event,at").order("at", { ascending: false }).limit(12);
    if (data) setEvents(data as Event[]);
  }, [sb]);

  useEffect(() => {
    void load();
    const ch = sb
      .channel(`grill-events-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "grill_events" }, () => void load())
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [userId, sb, load]);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-xs">
      {events.length === 0 && <p className="text-white/40">No events yet.</p>}
      <ul className="space-y-1.5">
        {events.map((ev) => (
          <li key={ev.id} className="flex items-center justify-between gap-3 text-white/70">
            <span>
              <span className={`mr-2 inline-block h-1.5 w-1.5 rounded-full ${ev.event === "answered" ? "bg-emerald-400" : ev.event === "expired" ? "bg-white/30" : "bg-ember"}`} />
              grill {ev.grill_id.slice(0, 8)} {ev.event}
            </span>
            <span className="text-white/40">{new Date(ev.at).toLocaleTimeString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
