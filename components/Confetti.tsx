// Pure CSS confetti burst. Positions come from the index, so it renders the same every time.
const COLORS = ["#fde68a", "#6ee7b7", "#ffffff", "#fbbf24", "#a7f3d0", "#fdba74"];

export default function Confetti({ count = 16 }: { count?: number }) {
  return (
    <span aria-hidden className="confetti">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 61 + 7) % 100}%`,
            background: COLORS[i % COLORS.length],
            animationDelay: `${(i % 5) * 0.07}s`,
            ["--dx" as string]: `${((i * 37) % 60) - 30}px`,
            ["--rot" as string]: `${200 + ((i * 83) % 360)}deg`,
          }}
        />
      ))}
    </span>
  );
}
