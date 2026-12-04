import Link from "next/link";
import { Settings } from "lucide-react";

/** The Body IQ barbell mark, the same shape as the app icon. */
function Mark() {
  return (
    <svg viewBox="76 150 360 212" aria-hidden="true" className="h-9 w-auto shrink-0 text-emerald-400" fill="currentColor">
      <rect x="164" y="238" width="184" height="36" rx="12" />
      <rect x="120" y="150" width="44" height="212" rx="16" />
      <rect x="348" y="150" width="44" height="212" rx="16" />
      <rect x="76" y="196" width="34" height="120" rx="13" />
      <rect x="402" y="196" width="34" height="120" rx="13" />
    </svg>
  );
}

/** Branded top bar for Home: mark, wordmark and tagline on the left, settings on the right. */
export function AppHeader() {
  return (
    <header className="flex items-center justify-between gap-3 border-b border-zinc-800 pb-4">
      <Link href="/dashboard" aria-label="Body IQ home" className="flex min-w-0 items-center gap-3">
        <Mark />
        <span className="min-w-0">
          <span className="block display text-2xl font-extrabold leading-none">
            BODY <span className="text-emerald-400">IQ</span>
          </span>
          <span className="mt-1 block text-xs font-medium text-zinc-500">Train · Fuel · Recover</span>
        </span>
      </Link>
      <Link href="/settings" aria-label="Settings" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-800 text-zinc-300 active:bg-zinc-900">
        <Settings size={20} strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </header>
  );
}
