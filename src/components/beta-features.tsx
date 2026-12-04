"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setBetaCoach } from "@/app/(app)/profile/beta-actions";
import { card } from "./ui";

/** Switches for features that aren't finished. Off by default. */
export function BetaFeatures({ coachOn }: { coachOn: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(coachOn);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function toggle(next: boolean) {
    setBusy(true);
    setNote(null);
    const res = await setBetaCoach(next);
    setBusy(false);
    if (res.error) return setNote(res.error);
    setOn(next);
    router.refresh();
  }

  return (
    <section className={`${card} mt-4`} aria-label="Beta features">
      <h2 className="text-sm text-zinc-400">Beta features</h2>
      <label className="mt-3 flex items-start gap-3">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void toggle(e.target.checked)} className="mt-1 h-5 w-5" />
        <span>
          <span className="block font-medium">Chat coach (beta)</span>
          <span className="block text-sm text-zinc-500">Ask questions about your sessions, fuel and races. It answers from your logs with fixed rules, not an AI model yet. Adds the coach button and coach links.</span>
        </span>
      </label>
      {note && <p role="status" className="mt-2 text-sm text-red-300">{note}</p>}
    </section>
  );
}
