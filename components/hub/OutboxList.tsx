"use client";
import { stateOf, type Grill, type Thread } from "@/lib/grills";
import FollowUpButton from "@/components/FollowUpButton";
import { OpenIcon } from "@/components/icons";
import GrillExchange from "@/components/hub/GrillExchange";
import { buddyBadge, type Buddy } from "@/components/hub/api";
import { input, pill } from "@/components/hub/ui";

type Props = {
  threads: Thread[];
  buddies: Buddy[];
  links: Record<string, string>;
  copied: string;
  cardId?: string;
  busy: boolean;
  messageFor: (g: Grill, link: string) => string;
  onCopy: (key: string, text: string) => void;
  onFollowUp: (g: Grill) => void;
  onShareCard: (g: Grill) => void;
};

// How this grill reached its recipient without a pasted link, as short badges.
function deliveryOf(g: Grill, buddies: Buddy[]): string[] {
  const out: string[] = [];
  const buddy = g.buddy_id ? buddies.find((b) => b.id === g.buddy_id) : undefined;
  if (buddy && buddyBadge(buddy).delivers === "bot") out.push("🤖 Bot");
  if (g.recipient_user_id) out.push("📥 Inbox");
  return out;
}

// Sent grills, grouped so a follow-up sits under the grill it follows: Q1 → A1 → Q2 → A2.
export default function OutboxList({ threads, buddies, links, copied, cardId, busy, messageFor, onCopy, onFollowUp, onShareCard }: Props) {
  return (
    <div className="space-y-3">
      {threads.map((thread) => {
        const multi = thread.grills.length > 1;
        const last = thread.grills[thread.grills.length - 1];
        const settled = thread.grills.every((g) => stateOf(g) === "answered");
        const who = last.recipient || thread.grills[0].recipient;
        return (
          <article key={thread.id} className={`rounded-2xl border p-4 transition ${settled ? "border-emerald-400/20 bg-emerald-400/[0.04]" : "border-white/10 bg-white/[0.03]"}`}>
            {multi && (
              <header className="mb-3 flex items-center justify-between gap-3 text-xs">
                <span className="font-medium text-white/70"><span aria-hidden>🧵 </span>Thread{who ? ` with ${who}` : ""}</span>
                <span className="text-white/40">{thread.grills.length} grills</span>
              </header>
            )}
            <ol className={multi ? "ml-1 space-y-5 border-l border-white/10 pl-5" : undefined}>
              {thread.grills.map((g, i) => {
                const state = stateOf(g);
                const link = links[g.id];
                const delivery = deliveryOf(g, buddies);
                return (
                  <li key={g.id} className="relative">
                    {multi && (
                      <span aria-hidden className={`absolute -left-[25.5px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[#12100f] ${state === "answered" ? "bg-emerald-400" : state === "pending" ? "pulse-amber bg-amber-300" : "bg-white/30"}`} />
                    )}
                    <GrillExchange grill={g} step={multi ? `Q${i + 1}` : undefined} delivery={delivery}>
                      {state === "answered" && <div className="mt-3"><FollowUpButton onClick={() => onFollowUp(g)} disabled={busy} /></div>}
                      {state === "pending" && link && (
                        <div className="mt-3 space-y-2">
                          <input readOnly aria-label="Answer link" value={link} className={`${input} text-xs`} onFocus={(e) => e.target.select()} />
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => onCopy(`m:${g.id}`, messageFor(g, link))} className={`${pill} border-ember/40 text-heat`}>
                              {copied === `m:${g.id}` ? "Copied" : "Copy message"}
                            </button>
                            <button type="button" onClick={() => onCopy(`l:${g.id}`, link)} className={pill}>
                              {copied === `l:${g.id}` ? "Copied" : "Copy link"}
                            </button>
                            <a href={link} target="_blank" rel="noopener noreferrer" className={pill}>Open<OpenIcon className="h-3 w-3" /></a>
                            {cardId !== g.id && <button type="button" onClick={() => onShareCard(g)} className={pill}>Share card</button>}
                          </div>
                        </div>
                      )}
                      {state === "pending" && !link && (
                        <p className="mt-2 text-xs text-white/35">
                          {delivery.length ? `Delivered. Waiting for ${g.recipient || "them"} to answer.` : "The answer link stays in the browser or agent that created this grill."}
                        </p>
                      )}
                    </GrillExchange>
                  </li>
                );
              })}
            </ol>
          </article>
        );
      })}
    </div>
  );
}
