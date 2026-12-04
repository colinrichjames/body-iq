import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found | Body IQ" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <p className="display text-sm font-extrabold">BODY <span className="text-emerald-400">IQ</span></p>
      <h1 className="mt-3 display text-[32px] font-bold leading-tight">We can&apos;t find that page</h1>
      <p className="mt-2 text-zinc-400">The link may be old, or the workout, race or scan it pointed to was deleted. Your data is fine.</p>
      <div className="mt-6 grid gap-3">
        <Link href="/dashboard" className="rounded-lg bg-emerald-500 px-4 py-3 text-center font-semibold text-ink active:bg-emerald-600">
          Back to dashboard
        </Link>
        <Link href="/workouts" className="rounded-lg border border-zinc-700 px-4 py-3 text-center text-zinc-100 active:bg-zinc-900">
          Go to training
        </Link>
      </div>
    </main>
  );
}
