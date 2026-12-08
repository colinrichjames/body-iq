import { suggestNext, type HistSession } from "./progression";
import type { Effort } from "./session-library";
import type { Block, WorkoutStructure } from "./types";

/**
 * One tap after a session ("Too easy / About right / Too hard") adjusts the next session of the same type, and the
 * adjustment is shown on that session, so it never changes silently.
 */

const QUOTE: Record<Effort, string> = { easy: "too easy", right: "about right", hard: "too hard" };
const r5 = (n: number) => Math.round(n / 5) * 5;

export type StrengthAdjust = { structure: WorkoutStructure; changed: number; lines: string[] };

/** New loads for the next strength session from the last logged performance and how it felt. */
export function adjustStrength(structure: WorkoutStructure, history: Record<string, HistSession[]>, effort: Effort): StrengthAdjust {
  const lines: string[] = [];
  const exercises = (structure.exercises ?? []).map((e) => {
    const s = suggestNext(e.name, history[e.name] ?? [], e.reps ?? 10, { effort });
    if (!s) return e;
    const d = Math.round((s.weight - s.from) * 10) / 10;
    const change = d === 0 ? "same weight" : `${d > 0 ? "+" : "-"}${Math.abs(d)} lb`;
    lines.push(`${e.name}: ${change}`);
    return { ...e, weight_lb: s.weight, note: `${change} — last time was '${QUOTE[effort]}' at ${s.from}` };
  });
  return { structure: { ...structure, exercises }, changed: lines.filter((l) => !l.endsWith("same weight")).length, lines };
}

export type EnduranceAdjust = { minutes: number; structure: WorkoutStructure | null; delta: number };

/** Longer after "too easy", shorter after "too hard", unchanged after "about right". Warm-up and cool-down stay as they are. */
export function adjustEndurance(w: { planned_duration_min: number | null; structure: WorkoutStructure | null }, effort: Effort): EnduranceAdjust | null {
  const base = w.planned_duration_min;
  if (!base) return null;
  const factor = effort === "easy" ? 1.1 : effort === "hard" ? 0.9 : 1;
  const minutes = Math.max(15, r5(base * factor));
  const blocks = w.structure?.blocks;
  if (!blocks?.length || minutes === base) return { minutes, structure: w.structure, delta: minutes - base };
  const fixed = blocks.filter((b) => b.name === "Warm-up" || b.name === "Cool-down").reduce((n, b) => n + (b.minutes ?? 0), 0);
  const scaled: Block[] = blocks.map((b) => (b.name === "Warm-up" || b.name === "Cool-down" ? b : { ...b, minutes: Math.max(5, minutes - fixed) }));
  return { minutes, structure: { ...w.structure, blocks: scaled }, delta: minutes - base };
}

/** The one-line reason shown on the adjusted session. Replaces an earlier adjustment line rather than stacking. */
export function withAdjustment(purpose: string | null | undefined, text: string): string {
  const base = (purpose ?? "").replace(/ · Adjusted:.*$/, "");
  return `${base}${base ? " · " : ""}Adjusted: ${text}`;
}

export const effortQuote = (e: Effort) => QUOTE[e];
