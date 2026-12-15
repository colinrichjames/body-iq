"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ACTIVE_WORKOUT_EVENT, activeElapsedMs, readActiveWorkout, writeActiveWorkout, type ActiveWorkout } from "@/lib/active-workout";

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

/** A banner at the top of every screen while a workout is minimized. It sits in the page flow, not over it, so it never covers the back button or header: the clock keeps running and one tap returns to it. */
export function ActiveWorkoutBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [w, setW] = useState<ActiveWorkout | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const sync = () => setW(readActiveWorkout());
    sync();
    window.addEventListener(ACTIVE_WORKOUT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ACTIVE_WORKOUT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [pathname]);

  useEffect(() => {
    if (!w) return;
    const t = setInterval(() => {
      setNow(Date.now());
      // Three hours with no activity: the server saves it, so drop the banner and reload what is on screen.
      if (!readActiveWorkout()) {
        setW(null);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [w, router]);

  // The Train page pins its own banner for the same workout.
  if (!w || pathname === "/workouts" || pathname.startsWith(`/workouts/${w.id}/start`)) return null;
  const resting = w.restEnd !== null && w.restEnd > now && !w.paused;

  return (
    <div className="mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] flex max-w-md sm:mx-auto items-center gap-2 rounded-full border border-emerald-500/40 bg-zinc-900/95 py-1.5 pl-4 pr-1.5 backdrop-blur md:max-w-2xl">
      <Link href={`/workouts/${w.id}/start`} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`Return to workout ${w.title}`}>
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${w.paused ? "bg-amber-400" : "animate-pulse bg-emerald-400"}`} />
        <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
          {w.title}
          {resting && <span className="text-zinc-500"> · resting</span>}
          {w.paused && <span className="text-amber-400"> · paused</span>}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-emerald-400">{clock(activeElapsedMs(w, now))}</span>
        <span className="shrink-0 rounded-full bg-emerald-500 px-3 py-1 text-sm font-semibold text-ink">Resume</span>
      </Link>
      <button type="button" onClick={() => writeActiveWorkout(null)} aria-label="Hide workout banner" className="shrink-0 px-2 py-1 text-zinc-500 active:text-zinc-300">
        &times;
      </button>
    </div>
  );
}
