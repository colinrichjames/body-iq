"use client";

import { ChevronRight, History, LayoutList, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { startQuickWorkout } from "@/app/(app)/workouts/actions";
import { SPLIT_PICKS } from "@/lib/quick-start";
import { HourField } from "@/app/(app)/workouts/quick/hour-field";

/** The full-width "Start Workout" button and its chooser: blank, from a template (the exercise picker), or repeat the last lifting session. */
export function StartWorkoutSheet() {
  const [open, setOpen] = useState(false);
  const row = "flex w-full items-center gap-3 rounded-xl bg-zinc-700 px-4 py-3.5 text-left active:opacity-80";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 w-full rounded-2xl bg-train px-4 py-4 text-[17px] font-semibold text-ink active:opacity-80">
        Start Workout
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" role="dialog" aria-modal="true" aria-label="Start a workout" onClick={() => setOpen(false)}>
          <div className="w-full max-w-md rounded-t-3xl bg-zinc-900 p-5 pb-8 md:max-w-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-[22px] font-bold">Start a workout</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full bg-zinc-700 p-2 text-zinc-300">
                <X size={18} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <form action={startQuickWorkout} className="mt-4">
              <input type="hidden" name="mode" value="split" />
              <HourField />
              <p className="mb-2 text-sm text-zinc-400">Build from your exercise library</p>
              <div className="grid grid-cols-4 gap-2">
                {SPLIT_PICKS.map((p) => (
                  <button key={p.key} type="submit" name="pattern" value={p.key} className="rounded-xl bg-zinc-700 px-1 py-3.5 text-[15px] font-semibold active:opacity-80">
                    {p.label}
                  </button>
                ))}
              </div>
            </form>
            <div className="mt-2 space-y-2">
              <form action={startQuickWorkout}>
                <input type="hidden" name="mode" value="empty" />
                <HourField />
                <button type="submit" className={row}>
                  <Plus size={20} strokeWidth={1.75} className="text-train" aria-hidden="true" />
                  <span className="flex-1">
                    <span className="block font-semibold">Blank workout</span>
                    <span className="block text-sm text-zinc-400">Empty. Add exercises as you go.</span>
                  </span>
                  <ChevronRight size={18} className="text-zinc-500" aria-hidden="true" />
                </button>
              </form>
              <Link href="/workouts/quick" className={row}>
                <LayoutList size={20} strokeWidth={1.75} className="text-train" aria-hidden="true" />
                <span className="flex-1">
                  <span className="block font-semibold">From template</span>
                  <span className="block text-sm text-zinc-400">Pick from your staples and recent exercises.</span>
                </span>
                <ChevronRight size={18} className="text-zinc-500" aria-hidden="true" />
              </Link>
              <form action={startQuickWorkout}>
                <input type="hidden" name="mode" value="repeat" />
                <HourField />
                <button type="submit" className={row}>
                  <History size={20} strokeWidth={1.75} className="text-train" aria-hidden="true" />
                  <span className="flex-1">
                    <span className="block font-semibold">Repeat last session</span>
                    <span className="block text-sm text-zinc-400">Your most recent finished lifting workout.</span>
                  </span>
                  <ChevronRight size={18} className="text-zinc-500" aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
