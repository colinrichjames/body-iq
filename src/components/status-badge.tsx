const STYLE: Record<string, { label: string; cls: string }> = {
  planned: { label: "Planned", cls: "border-zinc-800 text-zinc-500" },
  in_progress: { label: "In progress", cls: "border-zinc-500 text-zinc-100" },
  completed: {
    label: "Completed",
    cls: "border-zinc-700 bg-zinc-800 text-zinc-100",
  },
  skipped: {
    label: "Skipped",
    cls: "border-zinc-800 text-zinc-500 line-through",
  },
  missed: { label: "Missed", cls: "border-zinc-600 text-zinc-300" },
};

/** One status look everywhere. Neutral on purpose: badges never use the action colour. */
export function StatusBadge({
  status,
  overdue = false,
}: {
  status: string;
  overdue?: boolean;
}) {
  const key = status === "planned" && overdue ? "missed" : status;
  const s = STYLE[key] ?? STYLE.planned;
  return (
    <span
      className={`inline-block shrink-0 rounded-full border px-2 py-0.5 text-xs ${s.cls}`}
    >
      {s.label}
    </span>
  );
}
