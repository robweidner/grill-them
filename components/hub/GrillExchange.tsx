import { questionCount, questionsOf, stateOf, timeLabel, type Grill } from "@/lib/grills";
import { StatusPill } from "@/components/ShareCard";
import { badge, badgeTone } from "@/components/hub/ui";

// One question-and-answer turn: what was asked, who it went to, and the answer once it lands.
// Used by the Outbox threads and by a buddy's conversation history.
export default function GrillExchange({ grill, step, incoming = false, delivery = [], children }: {
  grill: Grill;
  // "Q2" inside a thread. Omitted for a grill that stands alone.
  step?: string;
  // true when the other person asked and the signed-in user is the one answering.
  incoming?: boolean;
  delivery?: string[];
  children?: React.ReactNode;
}) {
  const state = stateOf(grill);
  const count = questionCount(grill);
  const who = incoming ? `From ${grill.asker || "someone"}` : grill.recipient ? `To ${grill.recipient}` : "";
  const facts = [who, timeLabel(grill.created_at)].filter(Boolean).join(" · ");

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 break-words text-sm font-medium text-white/90">
          {step && <span className="mr-2 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white/60">{step}</span>}
          {grill.question}
        </p>
        {incoming && state === "pending"
          ? <span className={`${badge} ${badgeTone.wait} uppercase tracking-wider`}>Needs you</span>
          : <StatusPill grill={grill} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/40">
        <span>{facts}</span>
        {count > 1 && <span className={`${badge} ${badgeTone.plain}`}>{count} questions</span>}
        {delivery.map((d) => <span key={d} className={`${badge} ${badgeTone.info}`}>{d}</span>)}
      </div>
      {count > 1 && (
        <details className="group mt-2 text-xs text-white/55">
          <summary className="cursor-pointer select-none rounded px-1 text-white/45 transition hover:text-white/80">Show all {count} questions</summary>
          <ol className="mt-1.5 space-y-1 pl-1">
            {questionsOf(grill).map((q, i) => (
              <li key={q.id} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-white/35">{i + 1}.</span>
                <span className="min-w-0 break-words"><span className="text-white/75">{q.header}</span> · {q.prompt}{q.multiSelect ? " (pick many)" : ""}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      {grill.answer && (
        <div className={`mt-3 rounded-xl px-4 py-3 text-sm text-white ${incoming ? "border border-emerald-400/30 bg-emerald-500/15" : "bg-fire"}`}>
          <p className="whitespace-pre-line break-words">{grill.answer}</p>
          <span className="mt-1 block text-xs text-white/75">{[incoming ? "You answered" : grill.answered_by, timeLabel(grill.answered_at)].filter(Boolean).join(" · ")}</span>
        </div>
      )}
      {children}
    </div>
  );
}
