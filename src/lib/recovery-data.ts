import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./dates";
import { dayType } from "./fuel-plan";
import { guard, type Guard } from "./guardrails";
import { classify } from "./intensity";
import { newestScanFirst } from "./scan-order";
import { computeReadiness, mergeCheckins, type Readiness } from "./readiness";
import { suggestAdjustments, type AdjSession, type Adjustment } from "./adjust";
import { loadSeasonContext } from "./season-data";
import { SEASON_PHASE_LABEL } from "./season";
import { byPhase, healthTrends, highlights, loadTrend, type LoadTrend, type Trend } from "./trends";
import type { DailyHealth, HealthDay, RecoveryCheckin, Workout } from "./types";

const CHECKIN_COLS = "day,sleep_hours,soreness,energy,rhr,hrv_ms,soreness_areas,fatigue,mood,stress,illness";

/** The phase key the guardrails use ("base", "build", ...) for a day, from the season plan. */
export async function phaseFor(supabase: SupabaseClient, userId: string, day: string): Promise<string | null> {
  const ctx = await loadSeasonContext(supabase, userId, day);
  return ctx.active?.weeks.find((w) => day >= w.weekStart && day <= w.weekEnd)?.phase ?? null;
}

async function bodyFat(supabase: SupabaseClient): Promise<number | null> {
  const { data } = await newestScanFirst(supabase.from("body_scans").select("body_fat_pct")).limit(1);
  const v = (data as { body_fat_pct: number | null }[] | null)?.[0]?.body_fat_pct;
  return v === null || v === undefined ? null : Number(v);
}

/** The fat-loss guardrails for one day. Used by the Day page (to switch the deficit off) and the Recovery page. */
export async function loadGuard(supabase: SupabaseClient, userId: string, today: string, phase: string | null, type: string, hasDeficit: boolean): Promise<Guard> {
  const [fat, weights, wk] = await Promise.all([
    bodyFat(supabase),
    supabase.from("weigh_ins").select("day,weight_lb").gte("day", addDays(today, -14)).order("day", { ascending: false }).returns<{ day: string; weight_lb: number }[]>(),
    supabase.from("workouts").select("status,sport").gte("workout_date", addDays(today, -6)).lte("workout_date", today).neq("sport", "mobility").returns<{ status: string; sport: string }[]>(),
  ]);
  const counted = wk.data ?? [];
  const planned = counted.length;
  const done = counted.filter((w) => w.status === "completed").length;
  return guard({ phase, dayType: type, hasDeficit, bodyFatPct: fat, weights: (weights.data ?? []).map((w) => ({ day: w.day, weight_lb: Number(w.weight_lb) })), completionPct7: planned ? Math.round((done / planned) * 100) : null, plannedSessions7: planned }, today);
}

export type RecoveryView = {
  rows: HealthDay[];
  readiness: Readiness | null;
  adjustments: Adjustment[];
  trends: Trend[];
  highlights: string[];
  load: LoadTrend;
  sleepByPhase: { phase: string; avg: number; days: number }[];
  guard: Guard;
  phaseLabel: string | null;
  sessionsToday: Workout[];
  tomorrow: string;
  checkin: RecoveryCheckin | null;
};

export async function loadRecoveryView(supabase: SupabaseClient, userId: string, today: string): Promise<RecoveryView> {
  const tomorrow = addDays(today, 1);
  const [health, checkins, weights, workouts, ctx, prof] = await Promise.all([
    supabase.from("daily_health").select("*").order("day", { ascending: false }).limit(28).returns<DailyHealth[]>(),
    supabase.from("recovery_checkins").select(CHECKIN_COLS).order("day", { ascending: false }).limit(28).returns<RecoveryCheckin[]>(),
    supabase.from("weigh_ins").select("day,weight_lb").gte("day", addDays(today, -28)).returns<{ day: string; weight_lb: number }[]>(),
    supabase.from("workouts").select("*").gte("workout_date", addDays(today, -28)).lte("workout_date", tomorrow).returns<Workout[]>(),
    loadSeasonContext(supabase, userId, today),
    supabase.from("profiles").select("dismissed_moves,plan_prefs").eq("id", userId).maybeSingle<{ dismissed_moves: string[] | null; plan_prefs: unknown }>(),
  ]);
  const rows = mergeCheckins(health.data ?? [], checkins.data ?? []);
  const readiness = computeReadiness(rows);
  const all = workouts.data ?? [];
  const todays = all.filter((w) => w.workout_date === today);
  const toAdj = (w: Workout): AdjSession => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min, status: w.status, hard: classify(w).level === "hard", long: dayType([w]) === "long" });
  const nextDayFree = !all.some((w) => w.workout_date === tomorrow && w.status === "planned" && classify(w).level === "hard");
  const sleepH = rows[0]?.day === today && rows[0].sleep_seconds !== null ? rows[0].sleep_seconds / 3600 : null;
  const adjustments = readiness && rows[0]?.day === today ? suggestAdjustments({ day: today, readiness, sessions: todays.map(toAdj), sleepH, nextDayFree, dismissed: prof.data?.dismissed_moves ?? [] }) : [];

  const wts = (weights.data ?? []).map((w) => ({ day: w.day, v: Number(w.weight_lb) }));
  const trends = healthTrends(rows, wts, today);
  const load = loadTrend(all.filter((w) => w.status === "completed").map((w) => ({ day: w.workout_date, min: w.actual_duration_min ?? w.planned_duration_min ?? 0 })), today);
  const weeks = ctx.active?.weeks ?? [];
  const phaseOf = (d: string) => {
    const w = weeks.find((x) => d >= x.weekStart && d <= x.weekEnd);
    return w ? SEASON_PHASE_LABEL[w.phase] : null;
  };
  const cur = weeks.find((w) => today >= w.weekStart && today <= w.weekEnd) ?? null;
  const sleepPts = rows.filter((r) => r.sleep_seconds !== null).map((r) => ({ day: r.day, v: Math.round((r.sleep_seconds! / 3600) * 10) / 10 }));
  const fuelPrefs = (prof.data?.plan_prefs as { fuel?: { cutKcal?: number } } | null)?.fuel;
  const g = await loadGuard(supabase, userId, today, cur?.phase ?? null, dayType(todays.filter((w) => w.status !== "skipped")), (fuelPrefs?.cutKcal ?? 0) > 0);
  return {
    rows,
    readiness,
    adjustments,
    trends,
    highlights: highlights(trends, load),
    load,
    sleepByPhase: byPhase(sleepPts, phaseOf),
    guard: g,
    phaseLabel: cur ? SEASON_PHASE_LABEL[cur.phase] : null,
    sessionsToday: todays,
    tomorrow,
    checkin: (checkins.data ?? []).find((c) => c.day === today) ?? null,
  };
}
