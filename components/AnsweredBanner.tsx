import FollowUpButton from "@/components/FollowUpButton";
import Confetti from "@/components/Confetti";
import { CloseIcon } from "@/components/icons";
import { timeLabel } from "@/lib/grills";

export type Flip = { id: string; recipient: string | null; question: string; answer: string | null; answered_by: string | null; answered_at: string | null };

// High-contrast on purpose: this is the moment the whole product exists for.
export default function AnsweredBanner({ flip, onDismiss, onFollowUp, busy }: { flip: Flip; onFollowUp: () => void; busy: boolean; onDismiss: () => void }) {
  const when = timeLabel(flip.answered_at) || timeLabel(new Date().toISOString());
  return (
    <div className="banner-in relative overflow-hidden rounded-2xl border border-emerald-200/70 bg-linear-to-br from-emerald-700 to-teal-800 p-4 pr-12 text-white shadow-[0_24px_70px_-18px_rgba(16,185,129,0.85)] sm:p-5 sm:pr-14">
      <Confetti />
      <p className="relative text-lg font-bold leading-snug sm:text-xl">
        <span aria-hidden>🔔 </span>{flip.recipient || "Your friend"} answered your grill!
      </p>
      <p className="relative mt-1 text-sm text-emerald-50/90">{flip.question}</p>
      <p className="relative mt-3 whitespace-pre-line break-words rounded-xl bg-white px-4 py-3 text-base font-semibold leading-snug text-emerald-950 shadow-sm">{flip.answer}</p>
      <p className="relative mt-2 text-xs text-emerald-50/85">{[flip.answered_by, when].filter(Boolean).join(" · ")}</p>
      <div className="mt-3"><FollowUpButton onClick={onFollowUp} disabled={busy} /></div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="absolute right-2.5 top-2.5 grid h-9 w-9 place-items-center rounded-full bg-black/15 text-white transition hover:bg-black/30"
      ><CloseIcon /></button>
    </div>
  );
}
