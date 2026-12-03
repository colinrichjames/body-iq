import { classify } from "./intensity";
import { paceKind, paceLabel, type DistUnit } from "./distance";
import { buildSteps } from "./steps";
import { restSummary } from "./context";
import { canStartOrFinish, headerFacts } from "./workout-header";
import type { Exercise, Workout } from "./types";

/**
 * What the home page shows for a session before you start it: length, distance, effort, what's in it, the rest
 * rules, and the right button. Everything comes from the planned workout; nothing is guessed.
 */
export type SessionOverview = {
  facts: string[];
  level: "Easy" | "Moderate" | "Hard";
  /** The first few things in the session, one per line. */
  lines: string[];
  /** How many more there are beyond `lines`. */
  more: number;
  rest: string | null;
  /** "Pace 9:30 / mi" or "Speed ..." for a planned run, bike, row or swim with a time and distance. */
  pace: string | null;
  /** A short description when there is no exercise or block list to show. */
  blurb: string | null;
  start: "Start workout" | "Start timer" | "Resume" | null;
};

const MAX_LINES = 5;
const LEVELS = { easy: "Easy", moderate: "Moderate", hard: "Hard" } as const;

function exerciseLine(e: Exercise, rounds?: number): string {
  const sets = rounds ?? e.sets ?? 1;
  const amount = e.seconds ? `${e.seconds} s` : e.reps ? `${e.reps}${e.unit === "m" ? " m" : ""}` : "";
  const weight = e.weight_lb ? ` @ ${e.weight_lb} lb` : "";
  return amount ? `${e.name}: ${sets} x ${amount}${weight}` : e.name;
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export function sessionOverview(w: Workout, unit: DistUnit = "mi"): SessionOverview {
  const s = w.structure;
  const exercises = s?.exercises ?? [];
  const blocks = s?.blocks ?? [];
  let all: string[] = [];
  if (exercises.length) all = exercises.map((e) => exerciseLine(e, s?.rounds));
  else if (blocks.length) all = blocks.map((b) => (b.detail ? `${b.name}: ${clip(b.detail, 60)}` : b.name));

  const steps = exercises.length ? buildSteps(w) : [];
  const rest = steps.length && exercises.length ? restSummary(steps, exercises.find((e) => (e.sets ?? s?.rounds ?? 1) > 1)?.name ?? exercises[0].name) : null;
  const hasGuide = exercises.length > 0 || blocks.length > 0;
  const pace = canStartOrFinish(w.status) && w.planned_duration_min && w.planned_distance_km ? paceLabel(w.sport, w.planned_duration_min, Number(w.planned_distance_km), unit, w.title) : null;

  return {
    facts: headerFacts(w, unit),
    level: LEVELS[classify(w).level],
    lines: all.slice(0, MAX_LINES),
    more: Math.max(0, all.length - MAX_LINES),
    rest,
    pace: pace ? `${paceKind(w.sport, w.title) === "bike" ? "Speed" : "Pace"} ${pace}` : null,
    blurb: all.length ? null : w.description ? clip(w.description.replace(/\s+/g, " ").trim(), 180) : null,
    start: !canStartOrFinish(w.status) ? null : w.status === "in_progress" ? "Resume" : hasGuide ? "Start workout" : "Start timer",
  };
}

const SPORT_LABEL: Record<string, string> = { strength: "Strength", run: "Run", bike: "Bike", swim: "Swim", hyrox: "HYROX", mobility: "Mobility", other: "Other" };

/**
 * Splits "Strength: Push" into the type ("Strength") and the name ("Push") so the card doesn't say the sport twice.
 * A title that doesn't start with its sport keeps its whole title as the name.
 */
export function splitTitle(sport: string, title: string): { type: string; name: string } {
  const type = SPORT_LABEL[sport] ?? sport;
  const m = /^([^:]{2,24}):\s*(.+)$/.exec(title.trim());
  if (m && m[1].trim().toLowerCase() === (SPORT_LABEL[sport] ?? sport).toLowerCase()) return { type, name: m[2].trim() };
  return { type, name: title.trim() };
}
