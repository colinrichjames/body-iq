import Link from "next/link";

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
    <header className="flex items-center justify-between gap-3 border-b border-zinc-900 pb-4">
      <Link href="/dashboard" aria-label="Body IQ home" className="flex min-w-0 items-center gap-3">
        <Mark />
        <span className="min-w-0">
          <span className="block text-2xl font-extrabold italic leading-none tracking-tight">
            BODY <span className="text-emerald-400">IQ</span>
          </span>
          <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.3em] text-zinc-500">Train · Fuel · Recover</span>
        </span>
      </Link>
      <Link href="/settings" aria-label="Settings" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/60 text-zinc-300 active:bg-zinc-800">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
        </svg>
      </Link>
    </header>
  );
}
