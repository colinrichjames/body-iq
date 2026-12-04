/** The coach's round avatar: an emoji, or the first letter of the coach's name. */
export function CoachAvatar({ name, avatar, size = 40 }: { name: string; avatar: string; size?: number }) {
  const letter = avatar === "initial";
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-semibold text-emerald-300"
      style={{ width: size, height: size, fontSize: size * (letter ? 0.45 : 0.55), lineHeight: 1 }}
    >
      {letter ? (name.trim()[0] ?? "C").toUpperCase() : avatar}
    </span>
  );
}
