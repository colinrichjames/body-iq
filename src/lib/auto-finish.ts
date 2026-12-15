import type { SupabaseClient } from "@supabase/supabase-js";
import { autoClosePlan, isStale } from "./stale-workout";
import type { WorkoutProgress } from "./types";

/** Saves every workout of this user that has sat in progress for three hours with no activity. Returns the ids it closed. */
export async function closeStaleWorkouts(supabase: SupabaseClient, userId: string, now = Date.now()): Promise<string[]> {
  const { data } = await supabase.from("workouts").select("id,progress,notes").eq("user_id", userId).eq("status", "in_progress").returns<{ id: string; progress: WorkoutProgress | null; notes: string | null }[]>();
  const closed: string[] = [];
  for (const w of data ?? []) {
    // A workout with no saved progress at all has nothing to judge idleness by; leave it.
    if (!w.progress || !isStale(w.progress, now)) continue;
    const { count } = await supabase.from("workout_sets").select("id", { count: "exact", head: true }).eq("workout_id", w.id).eq("skipped", false);
    const plan = autoClosePlan(w.progress, count ?? 0, w.notes);
    const { error } = await supabase.from("workouts").update(plan.patch).eq("id", w.id).eq("status", "in_progress");
    if (!error) closed.push(w.id);
  }
  return closed;
}
