/** A workout that was minimized (left on screen-leave without pausing): kept on this phone so the app can show a banner and the clock keeps running. */
export const ACTIVE_WORKOUT_KEY = "bodyiq-active-workout";
export const ACTIVE_WORKOUT_EVENT = "bodyiq-active-workout-change";

export type ActiveWorkout = {
  id: string;
  title: string;
  /** Workout time at the moment it was minimized. */
  elapsedMs: number;
  /** When it was minimized (ms since epoch). */
  at: number;
  paused: boolean;
  /** Absolute end of the current rest, if one was running. */
  restEnd: number | null;
};

export function readActiveWorkout(): ActiveWorkout | null {
  try {
    const d = JSON.parse(localStorage.getItem(ACTIVE_WORKOUT_KEY) ?? "null");
    if (d && typeof d.id === "string" && typeof d.elapsedMs === "number" && typeof d.at === "number") {
      return { id: d.id, title: typeof d.title === "string" ? d.title : "Workout", elapsedMs: d.elapsedMs, at: d.at, paused: Boolean(d.paused), restEnd: typeof d.restEnd === "number" ? d.restEnd : null };
    }
  } catch {
    // storage unavailable or corrupt
  }
  return null;
}

export function writeActiveWorkout(w: ActiveWorkout | null) {
  try {
    if (w) localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(w));
    else localStorage.removeItem(ACTIVE_WORKOUT_KEY);
    window.dispatchEvent(new Event(ACTIVE_WORKOUT_EVENT));
  } catch {
    // storage unavailable
  }
}

/** Workout time now, counting the time spent elsewhere in the app unless it was paused. */
export function activeElapsedMs(w: ActiveWorkout, now: number): number {
  return w.elapsedMs + (w.paused ? 0 : Math.max(0, now - w.at));
}
