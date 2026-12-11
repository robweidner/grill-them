// The ready-to-paste message, drawn as a chat bubble. Without a link it shows a placeholder chip (form preview).
export default function MessageBubble({ lead, link, className = "" }: { lead: string; link?: string; className?: string }) {
  return (
    <div className={`flex justify-end ${className}`}>
      <p className="max-w-full select-text rounded-3xl rounded-br-lg border border-white/10 bg-white/[0.07] px-4 py-3 text-[15px] leading-relaxed text-white/90 sm:max-w-[92%]">
        {lead}{" "}
        {link ? (
          <span className="break-all font-medium text-heat">{link}</span>
        ) : (
          <span className="whitespace-nowrap rounded-full border border-dashed border-heat/40 px-2 py-0.5 text-xs text-heat/80">your private link</span>
        )}
      </p>
    </div>
  );
}
