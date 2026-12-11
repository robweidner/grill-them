// Class strings shared by the Hub panels, so every tab reads as one surface.
export const input =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-white placeholder-white/30 outline-none transition focus:border-ember/60 focus:bg-white/[0.07] disabled:opacity-50";
export const label = "mb-1.5 block px-1 text-xs font-medium uppercase tracking-wider text-white/50";
export const pill =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3 py-2 text-xs transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50";
export const headerPill = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 transition";
export const panel = "rounded-3xl border border-white/10 bg-[#141110]/90 p-5 sm:p-6";
export const sectionTitle = "text-sm font-medium uppercase tracking-wider text-white/50";
export const primaryBtn =
  "bg-fire inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-white shadow-[0_12px_40px_-14px_rgba(255,77,31,0.9)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
export const amberBtn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-amber-300 px-4 py-2 text-sm font-semibold text-black transition hover:bg-amber-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
export const errorBox = "rounded-xl border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200";
export const badge = "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4";
export const badgeTone = {
  ok: "border-emerald-400/35 bg-emerald-400/10 text-emerald-200",
  wait: "border-amber-300/40 bg-amber-300/10 text-amber-200",
  plain: "border-white/15 bg-white/[0.04] text-white/60",
  info: "border-sky-300/30 bg-sky-400/10 text-sky-200",
} as const;
export type BadgeTone = keyof typeof badgeTone;
