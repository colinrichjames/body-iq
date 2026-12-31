import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "../dates";
import { loadNutritionDays } from "../nutrition-data";
import { lowReadinessDays, mergeCheckins } from "../readiness";
import { loadTrend } from "../trends";
import { reviewWeek } from "../weekly-review";
import type { DailyHealth, RecoveryCheckin } from "../types";
import type { WeekFacts } from "./weekly";

/** The facts of the week that just ended (Monday to Sunday before today's week). Pure reads. */
export async function loadWeekFacts(db: SupabaseClient, userId: string, today: string): Promise<WeekFacts> {
  const { start, end } = reviewWeek(today);
  const [wk, nutrition, health, checks, weigh, prior, prof] = await Promise.all([
    db.from("workouts").select("workout_date,status,planned_duration_min,actual_duration_min,sport").gte("workout_date", start).lte("workout_date", end),
    loadNutritionDays(db, start),
    db.from("daily_health").select("*").lte("day", end).order("day", { ascending: false }).limit(10).returns<DailyHealth[]>(),
    db.from("recovery_checkins").select("day,sleep_hours,soreness,energy,rhr,hrv_ms,soreness_areas,fatigue,mood,stress,illness").lte("day", end).order("day", { ascending: false }).limit(10).returns<RecoveryCheckin[]>(),
    db.from("weigh_ins").select("day,weight_lb").gte("day", addDays(start, -4)).lte("day", end).order("day").returns<{ day: string; weight_lb: number }[]>(),
    db.from("workouts").select("workout_date,planned_duration_min,actual_duration_min").eq("status", "completed").gte("workout_date", addDays(start, -21)).lte("workout_date", end),
    db.from("profiles").select("calorie_target,protein_target_g").eq("id", userId).maybeSingle<{ calorie_target: number | null; protein_target_g: number | null }>(),
  ]);
  const ws = (wk.data ?? []).filter((w) => w.sport !== "mobility");
  const done = ws.filter((w) => w.status === "completed");
  const minutes = done.reduce((n, w) => n + (Number(w.actual_duration_min ?? w.planned_duration_min) || 0), 0);
  const food = nutrition.filter((d) => d.day >= start && d.day <= end && (d.calories ?? 0) > 0);
  const prot = food.filter((d) => (d.protein_g ?? 0) > 0);
  const target = prof.data?.protein_target_g ?? null;
  const rows = mergeCheckins(health.data ?? [], checks.data ?? []);
  const nights = rows.filter((r) => r.day >= start && r.day <= end && r.sleep_seconds !== null).map((r) => r.sleep_seconds! / 3600);
  const w = weigh.data ?? [];
  const first = w.filter((x) => x.day <= addDays(start, 1)).at(-1) ?? w.find((x) => x.day >= start);
  const last = [...w].reverse().find((x) => x.day >= addDays(end, -2));
  const changePct = first && last && first.day !== last.day && Number(first.weight_lb) > 0 ? Math.round(((Number(last.weight_lb) - Number(first.weight_lb)) / Number(first.weight_lb)) * 1000) / 10 : null;
  const avgCal = food.length ? Math.round(food.reduce((n, d) => n + (d.calories ?? 0), 0) / food.length) : null;
  return {
    week: { start, end },
    sessions: { due: ws.length, done: done.length, skipped: ws.filter((x) => x.status === "skipped").length, minutes: Math.round(minutes) },
    fuel: { loggedDays: food.length, avgCalories: avgCal, calorieTarget: prof.data?.calorie_target ?? null, proteinHitDays: target ? prot.filter((d) => (d.protein_g ?? 0) >= target * 0.95).length : 0, proteinLoggedDays: target ? prot.length : 0 },
    sleep: { nights: nights.length, avgHours: nights.length ? Math.round((nights.reduce((a, b) => a + b, 0) / nights.length) * 10) / 10 : null },
    recovery: { lowDays: lowReadinessDays(rows) },
    weight: { changePct },
    load: loadTrend((prior.data ?? []).map((x) => ({ day: x.workout_date as string, min: Number(x.actual_duration_min ?? x.planned_duration_min) || 0 })), end),
  };
}
