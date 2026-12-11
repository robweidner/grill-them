export default function FollowUpButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="relative inline-flex min-h-11 items-center rounded-full bg-amber-300 px-4 text-sm font-semibold text-black transition hover:bg-amber-200 disabled:opacity-50">
      Ask follow-up
    </button>
  );
}
