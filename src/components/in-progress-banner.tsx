"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { activeElapsedMs, readActiveWorkout } from "@/lib/active-workout";

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/**
 * Pinned card for a workout that is in progress: the one running on this phone, else one saved as in progress on the server.
 * Renders nothing when there is neither.
 */
export function InProgressBanner({ server }: { server: { id: string; title: string; savedElapsedMs: number } | null }) {
  const [now, setNow] = useState<number | null>(null);
  const [local, setLocal] = useState<ReturnType<typeof readActiveWorkout>>(null);
  useEffect(() => {
    queueMicrotask(() => {
      setLocal(readActiveWorkout());
      setNow(Date.now());
    });
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // A clock running on this phone wins; otherwise what the server saved.
  const id = local?.id ?? server?.id;
  if (!id) return null;
  const title = local ? local.title : (server?.title ?? "Workout");
  const elapsed = local && now !== null ? activeElapsedMs(local, now) : (server?.savedElapsedMs ?? 0);
  return (
    <section aria-label="Workout in progress" className="rounded-2xl bg-zinc-900 p-5 ring-1 ring-train/60">
      <p className="flex items-center gap-2 text-sm font-semibold text-train">
        <span aria-hidden="true" className="h-2 w-2 animate-pulse rounded-full bg-train" />
        In progress
      </p>
      <p className="mt-2 truncate text-[22px] font-bold">{title}</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="num display text-[40px] font-bold leading-none tabular-nums" aria-label="Elapsed time">
          {clock(elapsed)}
        </p>
        <Link href={`/workouts/${id}/start`} className="rounded-xl bg-train px-6 py-3 text-[17px] font-semibold text-ink active:opacity-80">
          Resume
        </Link>
      </div>
    </section>
  );
}
