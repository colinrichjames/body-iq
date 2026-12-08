"use client";

import { useState } from "react";
import { EFFORT_LABEL, type Effort } from "@/lib/session-library";
import { rateEffort } from "../effort-actions";

/** Three buttons after a session. The next session of the same type adjusts, and says so. */
export function EffortButtons({ workoutId, current }: { workoutId: string; current: Effort | null }) {
  const [picked, setPicked] = useState<Effort | null>(current);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function pick(e: Effort) {
    setBusy(true);
    const r = await rateEffort(workoutId, e);
    if (r.ok) setPicked(e);
    setMsg(r.message);
    setBusy(false);
  }
  return (
    <section className="mt-5 rounded-2xl bg-zinc-900 p-5" aria-label="How did it feel">
      <h2 className="text-[17px] font-semibold">How did it feel?</h2>
      <p className="mt-1 text-sm text-zinc-400">One tap. Your next session of this type adjusts.</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Effort">
        {(["easy", "right", "hard"] as Effort[]).map((e) => (
          <button key={e} type="button" disabled={busy} onClick={() => void pick(e)} aria-pressed={picked === e} className={`rounded-xl px-2 py-3 text-sm font-semibold active:opacity-80 disabled:opacity-50 ${picked === e ? "bg-emerald-500 text-ink" : "bg-zinc-700 text-zinc-100"}`}>
            {EFFORT_LABEL[e]}
          </button>
        ))}
      </div>
      {msg && <p className="mt-3 text-sm text-zinc-300" role="status">{msg}</p>}
    </section>
  );
}
