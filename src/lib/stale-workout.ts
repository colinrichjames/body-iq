import type { BlockLog, WorkoutProgress } from "./types";

/** A workout left open with no activity for this long is saved as it stands. */
export const STALE_MS = 3 * 3600 * 1000;
const MIN_ELAPSED_MS = 10 * 60 * 1000;

const savedAt = (p: WorkoutProgress) => Date.parse(p.updatedAt);

/** True when the last progress save is at least three hours old. */
export function isStale(p: WorkoutProgress | null | undefined, now: number): boolean {
  if (!p) return false;
  const t = savedAt(p);
  return Number.isFinite(t) && now - t >= STALE_MS;
}

export const AUTO_NOTE = "Saved automatically: no activity for 3 hours.";

export type AutoClose =
  | { kind: "complete"; patch: { status: "completed"; progress: null; completed_at: string; actual_duration_min: number; notes: string; block_results?: BlockLog[] } }
  | { kind: "reset"; patch: { status: "planned"; progress: null } };

/**
 * What to do with a stale workout. One with sets logged, blocks done or at least 10 minutes in is completed as it stands:
 * finished at the last save, with the time that was actually worked, not the time it sat open. Anything less goes back to planned.
 */
export function autoClosePlan(p: WorkoutProgress, setCount: number, notes: string | null): AutoClose {
  const done = setCount > 0 || (p.blocks?.length ?? 0) > 0 || p.elapsedMs >= MIN_ELAPSED_MS;
  if (!done) return { kind: "reset", patch: { status: "planned", progress: null } };
  return {
    kind: "complete",
    patch: {
      status: "completed",
      progress: null,
      completed_at: new Date(savedAt(p)).toISOString(),
      actual_duration_min: Math.max(1, Math.round(Math.min(p.elapsedMs, 12 * 3600 * 1000) / 60000)),
      notes: notes?.trim() ? notes : AUTO_NOTE,
      ...(p.blocks?.length ? { block_results: p.blocks } : {}),
    },
  };
}
