import { deficitAllowed } from "./session-fuel";

/**
 * Fat-loss guardrails. A small deficit is allowed only on rest or light days in Base, never at or below 10% body fat,
 * and the app tells you to eat more when weight drops fast or sessions fade. Deterministic; the numbers are not the
 * model's to change.
 */

export type GuardInput = {
  phase: string | null;
  dayType: string;
  hasDeficit: boolean;
  bodyFatPct: number | null;
  /** Newest first. */
  weights: { day: string; weight_lb: number }[];
  completionPct7: number | null;
  plannedSessions7: number;
};
export type Guard = { deficitOk: boolean; reasons: string[]; eatMore: string[] };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Percent of body weight lost over about a week: the last three weigh-ins against the three from days 7 to 10. */
export function weeklyLossPct(weights: { day: string; weight_lb: number }[], today: string): number | null {
  const age = (d: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
  const now = avg(weights.filter((w) => age(w.day) >= 0 && age(w.day) <= 3).map((w) => w.weight_lb));
  const then = avg(weights.filter((w) => age(w.day) >= 7 && age(w.day) <= 10).map((w) => w.weight_lb));
  if (now === null || then === null || then <= 0) return null;
  return Math.round(((then - now) / then) * 1000) / 10;
}

export function guard(i: GuardInput, today: string): Guard {
  const reasons: string[] = [];
  const eatMore: string[] = [];
  let ok = true;
  if (!deficitAllowed(i.phase)) {
    ok = false;
    reasons.push("No deficit in Build, Peak, taper or race week. Fuel the work.");
  } else if (!["rest", "light"].includes(i.dayType)) {
    ok = false;
    reasons.push("A deficit is only for rest and light days. Today is a training day.");
  }
  if (i.bodyFatPct !== null && i.bodyFatPct <= 10) {
    ok = false;
    reasons.push(`Body fat is ${i.bodyFatPct}%. No deficit at or below 10%.`);
  }
  const loss = weeklyLossPct(i.weights, today);
  if (loss !== null && loss > 1) {
    ok = false;
    eatMore.push(`Weight is down ${loss}% in about a week, faster than a deficit should run. Eat more.`);
  }
  if (i.hasDeficit && i.plannedSessions7 >= 3 && i.completionPct7 !== null && i.completionPct7 < 60) {
    ok = false;
    eatMore.push(`You finished ${i.completionPct7}% of this week's sessions. When sessions fade, the deficit is the first thing to drop. Eat more.`);
  }
  return { deficitOk: ok, reasons, eatMore };
}
