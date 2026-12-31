import type { SupabaseClient } from "@supabase/supabase-js";
import { sanitizePattern, sanitizeWorkDay, workFor, type DayRules, type WorkDay, type WorkPattern } from "./day-plan";
import { sanitizeSeasonPrefs } from "./season";
import type { Profile, Workout } from "./types";

export type DayData = {
  profile: Profile | null;
  pattern: WorkPattern;
  /** Work for each requested day (own setting, else the weekday default). */
  work: Record<string, WorkDay | null>;
  /** Days with their own setting. */
  own: Record<string, WorkDay>;
  workouts: Workout[];
  rules: DayRules;
  dismissed: string[];
};

/** Everything the day and week screens share, for a run of dates. */
export async function loadDayData(supabase: SupabaseClient, userId: string, days: string[]): Promise<DayData> {
  const first = days[0];
  const last = days[days.length - 1];
  const [{ data: profile }, { data: wd }, { data: wk }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
    supabase.from("work_days").select("day,mode,work_start,work_end,commute_min").gte("day", first).lte("day", last),
    supabase.from("workouts").select("*").gte("workout_date", first).lte("workout_date", last).order("workout_date").order("created_at").returns<Workout[]>(),
  ]);
  const pattern = sanitizePattern(profile?.work_pattern);
  const own: Record<string, WorkDay> = {};
  for (const r of wd ?? []) {
    const w = sanitizeWorkDay(r);
    if (w) own[String(r.day)] = w;
  }
  const work: Record<string, WorkDay | null> = {};
  for (const d of days) work[d] = workFor(d, pattern, own).work;
  const prefs = sanitizeSeasonPrefs(profile?.plan_prefs);
  return {
    profile: profile ?? null,
    pattern,
    work,
    own,
    workouts: wk ?? [],
    rules: { poolDays: prefs.swimDays ?? (prefs.poolDays.length && prefs.poolDays.length < 7 ? prefs.poolDays : null), noCardio: prefs.noCardio },
    dismissed: profile?.dismissed_moves ?? [],
  };
}
