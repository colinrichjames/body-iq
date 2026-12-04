import Link from "next/link";
import { Settings } from "lucide-react";

/** The Body IQ mark: the score ring in three pillar segments, the same shape as the app icon. */
function Mark() {
  const c = 2 * Math.PI * 40;
  const seg = c / 3 - 6;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="h-9 w-9 shrink-0"
      fill="none"
      strokeWidth="11"
      strokeLinecap="round"
    >
      {["#ff7a1a", "#30d158", "#7d7aff"].map((col, i) => (
        <circle
          key={col}
          cx="50"
          cy="50"
          r="40"
          stroke={col}
          strokeDasharray={`${seg} ${c}`}
          transform={`rotate(${-90 + i * 120 + 6} 50 50)`}
        />
      ))}
    </svg>
  );
}

/** Branded top bar for Home: mark, wordmark and tagline on the left, settings on the right. */
export function AppHeader() {
  return (
    <header className="flex items-center justify-between gap-3 pb-2">
      <Link
        href="/dashboard"
        aria-label="Body IQ home"
        className="flex min-w-0 items-center gap-3"
      >
        <Mark />
        <span className="min-w-0">
          <span className="block display text-[20px] font-bold leading-none">
            Body IQ
          </span>
          <span className="mt-1 block text-xs font-medium text-zinc-500">
            Train · Fuel · Recover
          </span>
        </span>
      </Link>
      <Link
        href="/settings"
        aria-label="Settings"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 active:opacity-80"
      >
        <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </header>
  );
}
