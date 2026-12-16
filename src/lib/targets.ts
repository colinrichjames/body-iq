import { fuelTargets, sanitizeFuel } from "./fuel-plan";
import type { Profile, Workout } from "./types";

export type DayTargets = { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };

/** A training day is any day with a planned or completed session (not skipped, not mobility-only). */
export function isTrainingDay(day: string, workouts: Workout[]): boolean {
  return workouts.some((w) => w.workout_date === day && w.status !== "skipped" && w.sport !== "mobility");
}

function calculatedTargets(day: string, workouts: Workout[], profile: Profile | null): DayTargets {
  // A saved fuel setup drives targets by day type; without one the fixed training/rest targets apply.
  const fuel = sanitizeFuel((profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  if (fuel) {
    const t = fuelTargets(fuel, day, workouts.filter((w) => w.workout_date === day));
    return { calories: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat };
  }
  const train: DayTargets = {
    calories: profile?.calorie_target ?? null,
    protein: profile?.protein_target_g ?? null,
    carbs: profile?.carbs_target_g ?? null,
    fat: profile?.fat_target_g ?? null,
  };
  if (isTrainingDay(day, workouts)) return train;
  return {
    calories: profile?.rest_calorie_target ?? train.calories,
    protein: profile?.rest_protein_g ?? train.protein,
    carbs: profile?.rest_carbs_g ?? train.carbs,
    fat: profile?.rest_fat_g ?? train.fat,
  };
}

/** Calories implied by macros (protein and carbs 4 per gram, fat 9). */
export const macroCalories = (protein: number | null, carbs: number | null, fat: number | null) =>
  protein === null || carbs === null || fat === null ? null : Math.round(protein * 4 + carbs * 4 + fat * 9);

/**
 * Do the macro targets add up to the calorie target? Returns a plain sentence when they are more than 8% apart
 * (a few percent is normal rounding), otherwise null.
 */
export function macroMismatch(t: DayTargets): string | null {
  const implied = macroCalories(t.protein, t.carbs, t.fat);
  if (implied === null || !t.calories) return null;
  const gap = implied - t.calories;
  if (Math.abs(gap) / t.calories <= 0.08) return null;
  return `Your protein, carbs and fat add up to ${implied.toLocaleString("en-US")} calories, ${Math.abs(gap).toLocaleString("en-US")} ${gap > 0 ? "more" : "fewer"} than the ${t.calories.toLocaleString("en-US")} target.`;
}

/** How many left or over, in words: "320 left" or "150 over". */
export const remainingText = (target: number, eaten: number, unit = "") => {
  const diff = Math.round(target - eaten);
  return diff >= 0 ? `${diff}${unit} left` : `${-diff}${unit} over`;
};

// --- Planned calories ---------------------------------------------------------------------------------------------------

/** Today's calories never go past planned + 15% unless the user opts in. */
export const OVER_PLAN_CAP = 0.15;

export type Macros = { protein: number; carbs: number; fat: number };

/**
 * Rescale macros to a new calorie total. Locked: protein stays, carbs and fat share what is left in their old ratio.
 * Unlocked: all three scale together.
 */
export function scaleMacros(m: Macros, calories: number, lockProtein: boolean): Macros {
  if (lockProtein) {
    const rest = 4 * m.carbs + 9 * m.fat;
    const left = Math.max(0, calories - 4 * m.protein);
    const f = rest > 0 ? left / rest : 0;
    return { protein: m.protein, carbs: Math.round(m.carbs * f), fat: Math.round(m.fat * f) };
  }
  const now = 4 * m.protein + 4 * m.carbs + 9 * m.fat;
  const f = now > 0 ? calories / now : 0;
  return { protein: Math.round(m.protein * f), carbs: Math.round(m.carbs * f), fat: Math.round(m.fat * f) };
}

export type DayPlan = {
  /** The goal you set. */
  planned: number | null;
  /** What the day-type model works out before the cap. */
  calculated: DayTargets;
  /** What the app uses today: the calculated day, held to planned + 15% (protein kept, carbs and fat scaled down). */
  today: DayTargets;
  /** today - planned (null when no planned calories). */
  adjustment: number | null;
  /** Calories the model wanted above the cap, 0 when not capped. */
  heldBack: number;
  /** One line: planned + adjustment = today. */
  line: string;
};

const n = (v: number) => Math.round(v).toLocaleString("en-US");

export function dayPlan(day: string, workouts: Workout[], profile: Profile | null): DayPlan {
  const calculated = calculatedTargets(day, workouts, profile);
  const planned = profile?.calorie_target ?? null;
  let today = calculated;
  let heldBack = 0;
  if (planned && calculated.calories !== null && !profile?.allow_over_plan) {
    const cap = Math.round(planned * (1 + OVER_PLAN_CAP));
    if (calculated.calories > cap) {
      heldBack = calculated.calories - cap;
      const macros = calculated.protein !== null && calculated.carbs !== null && calculated.fat !== null ? scaleMacros({ protein: calculated.protein, carbs: calculated.carbs, fat: calculated.fat }, cap, true) : null;
      today = { calories: cap, protein: macros?.protein ?? calculated.protein, carbs: macros?.carbs ?? calculated.carbs, fat: macros?.fat ?? calculated.fat };
    }
  }
  const adjustment = planned && today.calories !== null ? today.calories - planned : null;
  let line: string;
  if (!planned) line = today.calories !== null ? `No planned calories set. Today is calculated from your day: ${n(today.calories)}.` : "No planned calories set.";
  else if (!adjustment) line = `${n(planned)} planned, no adjustment today = ${n(planned)}`;
  else {
    const kind = adjustment > 0 ? "training" : "lighter day";
    line = `${n(planned)} planned ${adjustment > 0 ? "+" : "-"} ${n(Math.abs(adjustment))} ${kind} = ${n(today.calories ?? planned)}`;
  }
  if (heldBack > 0) line += `. Training burn alone would add ${n(heldBack + (adjustment ?? 0))}; held to +${Math.round(OVER_PLAN_CAP * 100)}%`;
  return { planned, calculated, today, adjustment, heldBack, line };
}

export function targetsFor(day: string, workouts: Workout[], profile: Profile | null): DayTargets {
  return dayPlan(day, workouts, profile).today;
}
