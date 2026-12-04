"use client";

import Link from "next/link";
import { btnGhost, btnPrimary } from "@/components/ui";

/** Shown when a screen fails to load. Same type and colours as the rest of the app. */
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main role="alert" className="mx-auto w-full max-w-md px-5 py-16">
      <h1 className="display text-[32px] font-bold leading-tight">This screen didn&apos;t load</h1>
      <p className="mt-2 text-zinc-400">Your data is fine. Try again, or go back to the dashboard.</p>
      <div className="mt-6 grid gap-3">
        <button type="button" onClick={reset} className={btnPrimary}>
          Try again
        </button>
        <Link href="/dashboard" className={`${btnGhost} text-center`}>
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
