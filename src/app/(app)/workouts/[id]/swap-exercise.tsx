"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { swapExercise } from "../effort-actions";

/** Swap one exercise for another of the same movement. Remembered for future sessions. */
export function SwapExercise({ workoutId, name, options }: { workoutId: string; name: string; options: string[] }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!options.length) return null;
  async function pick(to: string) {
    setBusy(true);
    const r = await swapExercise(workoutId, name, to);
    setMsg(r.message);
    setBusy(false);
    if (r.ok) {
      setOpen(false);
      router.refresh();
    }
  }
  return (
    <div className="mt-1">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-xs text-emerald-400">
        Swap this exercise
      </button>
      {open && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {options.map((o) => (
            <li key={o}>
              <button type="button" disabled={busy} onClick={() => void pick(o)} className="rounded-full bg-zinc-700 px-3 py-2 text-sm text-zinc-100 active:opacity-80 disabled:opacity-50">
                {o}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="mt-1 text-xs text-zinc-400" role="status">{msg}</p>}
    </div>
  );
}
