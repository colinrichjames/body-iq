import { timeLabel } from "./day-plan";
import type { Readiness } from "./readiness";

/**
 * What to do about today's readiness. Deterministic. Each suggestion is Apply or Dismiss: nothing changes until the
 * athlete taps Apply, and a dismissal sticks for the day. Illness is never diagnosed; it is a reason to rest.
 */

export type AdjustKind = "proceed" | "trim" | "swap" | "skip" | "fuel" | "bed";
export type AdjSession = { id: string; title: string; sport: string; minutes: number | null; status: string; hard: boolean; long: boolean };
export type Adjustment = { key: string; kind: AdjustKind; text: string; reason: string; workoutId?: string; /** Apply writes something. Advice only has Dismiss. */ apply: boolean };

export const adjKey = (day: string, kind: AdjustKind, id = "") => `adj:${day}:${kind}:${id}`;
const trimmed = (min: number) => Math.max(20, Math.round((min * 0.75) / 5) * 5);

export function suggestAdjustments(a: { day: string; readiness: Readiness; sessions: AdjSession[]; sleepH: number | null; nextDayFree: boolean; dismissed: string[]; wakeMin?: number | null }): Adjustment[] {
  const { readiness: r, day } = a;
  const planned = a.sessions.filter((s) => s.status === "planned" && s.sport !== "mobility");
  const out: Adjustment[] = [];
  const add = (x: Adjustment) => void (!a.dismissed.includes(x.key) && out.push(x));

  if (r.illness >= 2) {
    for (const s of planned.slice(0, 3)) add({ key: adjKey(day, "skip", s.id), kind: "skip", workoutId: s.id, apply: true, text: `Skip ${s.title}`, reason: "Fever or flu-like symptoms: rest, not training." });
  } else if (r.illness === 1) {
    for (const s of planned.filter((x) => x.minutes).slice(0, 3)) add({ key: adjKey(day, "trim", s.id), kind: "trim", workoutId: s.id, apply: true, text: `Trim ${s.title} to ${trimmed(s.minutes!)} min, easy`, reason: "Mild symptoms: keep it short and easy, or skip." });
  } else if (r.status === "red") {
    for (const s of planned.slice(0, 3)) {
      if (s.hard && a.nextDayFree) add({ key: adjKey(day, "swap", s.id), kind: "swap", workoutId: s.id, apply: true, text: `Move ${s.title} to tomorrow`, reason: "Under-recovered with a hard session today." });
      else if (s.minutes) add({ key: adjKey(day, "trim", s.id), kind: "trim", workoutId: s.id, apply: true, text: `Trim ${s.title} to ${trimmed(s.minutes)} min`, reason: "Under-recovered: shorter and easier." });
    }
  } else if (r.status === "amber") {
    for (const s of planned.filter((x) => x.hard && x.minutes).slice(0, 2)) add({ key: adjKey(day, "trim", s.id), kind: "trim", workoutId: s.id, apply: true, text: `Trim ${s.title} to ${trimmed(s.minutes!)} min`, reason: "Mixed signals before a hard session." });
    const long = planned.find((s) => s.long);
    if (long) add({ key: adjKey(day, "fuel", long.id), kind: "fuel", workoutId: long.id, apply: false, text: `Eat the full fuel plan around ${long.title}`, reason: "Under-fuelling on a tired day makes it worse." });
  }
  if (r.illness === 0 && a.sleepH !== null && a.sleepH < 6.5 && out.length < 3) {
    const bed = timeLabel((((a.wakeMin ?? 6 * 60 + 30) - 8 * 60) % 1440 + 1440) % 1440);
    add({ key: adjKey(day, "bed", ""), kind: "bed", apply: false, text: `Lights out by ${bed} tonight`, reason: `You slept ${a.sleepH.toFixed(1)} h.` });
  }
  if (out.length === 0 && r.status === "green") add({ key: adjKey(day, "proceed", ""), kind: "proceed", apply: false, text: "Train as planned", reason: "Nothing is flagging." });
  return out.slice(0, 4);
}

export const TRIMMED = trimmed;

/** Plain, non-diagnostic guidance when the athlete reports symptoms. */
export function illnessAdvice(level: number): string[] {
  if (level >= 2) return ["Rest today. No training with a fever or flu-like symptoms, and wait until you've been fever-free for 24 hours before easy movement.", "See a clinician if it lasts more than a few days, or straight away for chest pain, trouble breathing, a racing heart or dizziness.", "This app can't tell what is wrong. It only stops pushing you."];
  if (level === 1) return ["Mild symptoms: keep it short and easy, or rest. Stop if symptoms spread below the neck, your heart rate runs high or you feel worse.", "If it hangs on or you're worried, check with a clinician."];
  return [];
}
