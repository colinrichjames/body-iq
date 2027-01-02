import { addDays, diffDays, startOfWeek } from "./dates";
import { plannedLoad, sessionLoad } from "./intensity";
import type { Workout } from "./types";

/**
 * Fitness, fatigue and form over time. Same model as the load summary: daily load is session RPE x minutes, fitness is
 * a 42-day exponential average, fatigue a 7-day one, form is fitness minus fatigue. Days after today use the planned
 * sessions (assumed RPE by type) and are marked projected. An estimate, not a TrainingPeaks clone.
 */

export type LoadWorkout = Pick<Workout, "workout_date" | "status" | "sport" | "title" | "rpe" | "actual_duration_min" | "planned_duration_min">;
export type FormDay = { day: string; load: number; ctl: number; atl: number; tsb: number; projected: boolean };

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Daily series from `from` to `to`. The averages start at the first completed session, so older history warms them up. */
export function formSeries(workouts: LoadWorkout[], today: string, from: string, to: string): FormDay[] {
  const daily = new Map<string, number>();
  const add = (d: string, n: number) => daily.set(d, (daily.get(d) ?? 0) + n);
  let first: string | null = null;
  for (const w of workouts) {
    if (w.status === "completed" && w.workout_date <= today) {
      add(w.workout_date, sessionLoad(w));
      if (!first || w.workout_date < first) first = w.workout_date;
    } else if (w.status === "planned" && w.workout_date > today) add(w.workout_date, plannedLoad(w));
  }
  if (!first) return [];
  const out: FormDay[] = [];
  let ctl = 0;
  let atl = 0;
  for (let d = first; d <= to; d = addDays(d, 1)) {
    const load = daily.get(d) ?? 0;
    ctl += (load - ctl) / 42;
    atl += (load - atl) / 7;
    if (d >= from) out.push({ day: d, load, ctl: r1(ctl), atl: r1(atl), tsb: r1(ctl - atl), projected: d > today });
  }
  return out;
}

export type FormState = "fresh" | "steady" | "loaded" | "overreached";
export function formState(tsb: number): FormState {
  if (tsb >= 5) return "fresh";
  if (tsb > -10) return "steady";
  if (tsb > -25) return "loaded";
  return "overreached";
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(r1(n))}`;

/** One plain sentence about form, leading with the number and what it means for the week. */
export function formHeadline(tsb: number, phase: string | null = null): string {
  const s = signed(tsb);
  switch (formState(tsb)) {
    case "fresh":
      return phase === "taper" || phase === "race" ? `Fresh ${s}. Right where a taper should land.` : `Fresh ${s}. Good week to absorb load.`;
    case "steady":
      return `Balanced ${s}. Fitness and fatigue are about level.`;
    case "loaded":
      return phase === "build" || phase === "peak" ? `Loaded ${s}. Expected in ${phase}; keep the easy days easy.` : `Loaded ${s}. You are carrying fatigue; protect sleep and keep easy days easy.`;
    case "overreached":
      return `Deep fatigue ${s}. Back off before you dig a hole.`;
  }
}

export type Spike = { pct: number; last7: number; avgPrior: number };

/** The last 7 days against the average week of the 3 before. More than 30% up (and a real amount of load) is a spike. */
export function loadSpike(series: FormDay[], today: string): Spike | null {
  const sum = (lo: number, hi: number) => series.filter((d) => !d.projected && diffDays(d.day, today) >= lo && diffDays(d.day, today) < hi).reduce((n, d) => n + d.load, 0);
  const last7 = sum(0, 7);
  const avgPrior = sum(7, 28) / 3;
  if (avgPrior < 300 || last7 < 600) return null;
  const pct = Math.round(((last7 - avgPrior) / avgPrior) * 100);
  return pct > 30 ? { pct, last7: Math.round(last7), avgPrior: Math.round(avgPrior) } : null;
}

export type FormWeek = { weekStart: string; load: number; ctl: number; atl: number; tsb: number; projected: boolean };

/** One row per Monday-based week: the week's total load and the averages at its end (or at today, for this week). */
export function weekly(series: FormDay[]): FormWeek[] {
  const by = new Map<string, FormDay[]>();
  for (const d of series) by.set(startOfWeek(d.day), [...(by.get(startOfWeek(d.day)) ?? []), d]);
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([weekStart, ds]) => {
    const end = ds[ds.length - 1];
    return { weekStart, load: Math.round(ds.reduce((n, d) => n + d.load, 0)), ctl: end.ctl, atl: end.atl, tsb: end.tsb, projected: ds.every((d) => d.projected) };
  });
}

export type Band = { from: string; to: string; phase: string };
/** Consecutive season weeks of the same phase become one band. */
export function phaseBands(weeks: { weekStart: string; weekEnd: string; phase: string }[]): Band[] {
  const out: Band[] = [];
  for (const w of [...weeks].sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1))) {
    const last = out[out.length - 1];
    if (last && last.phase === w.phase && addDays(last.to, 1) === w.weekStart) last.to = w.weekEnd;
    else out.push({ from: w.weekStart, to: w.weekEnd, phase: w.phase });
  }
  return out;
}

/** Bands that get shaded: the weeks where load is meant to drop. */
export const SHADED = new Set(["taper", "race", "recovery"]);

export type Confidence = { level: "low" | "medium" | "high"; reason: string };
/** How far to trust the numbers: days of history, and how many sessions carry a logged RPE instead of an assumed one. */
export function confidence(workouts: LoadWorkout[], today: string): Confidence {
  const done = workouts.filter((w) => w.status === "completed" && w.workout_date <= today);
  if (done.length === 0) return { level: "low", reason: "No completed sessions yet." };
  const days = diffDays(done.map((w) => w.workout_date).sort()[0], today) + 1;
  const rated = done.filter((w) => w.rpe !== null).length;
  const share = Math.round((rated / done.length) * 100);
  if (days < 14 || done.length < 4) return { level: "low", reason: `Only ${done.length} completed session${done.length === 1 ? "" : "s"} over ${days} days.` };
  if (days < 42 || share < 50) return { level: "medium", reason: `${days} days of history; ${share}% of sessions have a logged RPE (the rest assume one by session type).` };
  return { level: "high", reason: `${days} days of history; ${share}% of sessions have a logged RPE.` };
}
