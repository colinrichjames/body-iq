/** A workout that was minimized (left on screen-leave without pausing): kept on this phone so the app can show a banner and the clock keeps running. */
export const ACTIVE_WORKOUT_KEY = "bodyiq-active-workout";
export const ACTIVE_WORKOUT_EVENT = "bodyiq-active-workout-change";

/** True when the last activity was at least three hours ago (same window the server uses to auto-save). */
export function isIdleLong(at: number, now: number): boolean {
  return now - at >= 3 * 3600 * 1000;
}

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

export function readActiveWorkout(now = Date.now()): ActiveWorkout | null {
  try {
    const d = JSON.parse(localStorage.getItem(ACTIVE_WORKOUT_KEY) ?? "null");
    if (d && typeof d.id === "string" && typeof d.elapsedMs === "number" && typeof d.at === "number") {
      // Minimized for 3 hours or more: the server has saved it, so the banner goes away.
      if (isIdleLong(d.at, now)) {
        localStorage.removeItem(ACTIVE_WORKOUT_KEY);
        return null;
      }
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
