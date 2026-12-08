import type { Exercise } from "./types";

/**
 * Movement patterns and the exercises that satisfy them. A session is built from patterns, not fixed lifts, so the
 * user's own exercises can come first and a swap always stays inside the same pattern.
 */

export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight";
export type PatternKey = "push" | "pull" | "legs" | "full";
export type Movement = { id: string; label: string; pattern: PatternKey[]; compound: boolean; /** The choices, best default first. */ options: { name: string; equipment: Equipment }[] };

export const MOVEMENTS: Movement[] = [
  { id: "h_press", label: "Horizontal press", pattern: ["push", "full"], compound: true, options: [{ name: "Dumbbell Bench Press", equipment: "dumbbell" }, { name: "Barbell Bench Press", equipment: "barbell" }, { name: "Machine Chest Press", equipment: "machine" }, { name: "Push-up", equipment: "bodyweight" }] },
  { id: "v_press", label: "Overhead / incline press", pattern: ["push"], compound: true, options: [{ name: "Incline Dumbbell Press", equipment: "dumbbell" }, { name: "Overhead Press", equipment: "barbell" }, { name: "Dumbbell Shoulder Press", equipment: "dumbbell" }, { name: "Machine Shoulder Press", equipment: "machine" }] },
  { id: "chest_iso", label: "Chest isolation", pattern: ["push"], compound: false, options: [{ name: "Dumbbell Fly", equipment: "dumbbell" }, { name: "Cable Fly", equipment: "cable" }, { name: "Pec Deck", equipment: "machine" }] },
  { id: "triceps", label: "Triceps", pattern: ["push"], compound: false, options: [{ name: "Tricep Extension", equipment: "dumbbell" }, { name: "Rope Pulldown", equipment: "cable" }, { name: "Dip", equipment: "bodyweight" }, { name: "Skull Crusher", equipment: "barbell" }] },
  { id: "v_pull", label: "Vertical pull", pattern: ["pull"], compound: true, options: [{ name: "Lat Pulldown", equipment: "cable" }, { name: "Pull-up", equipment: "bodyweight" }, { name: "Assisted Pull-up", equipment: "machine" }] },
  { id: "row", label: "Row", pattern: ["pull", "full"], compound: true, options: [{ name: "Seated Row", equipment: "cable" }, { name: "Dumbbell Row", equipment: "dumbbell" }, { name: "Barbell Row", equipment: "barbell" }, { name: "Machine Row", equipment: "machine" }] },
  { id: "rear", label: "Rear delts / upper back", pattern: ["pull"], compound: false, options: [{ name: "Face Pull", equipment: "cable" }, { name: "Reverse Fly", equipment: "dumbbell" }, { name: "Rear Delt Machine", equipment: "machine" }] },
  { id: "biceps", label: "Biceps", pattern: ["pull"], compound: false, options: [{ name: "Preacher Curl", equipment: "barbell" }, { name: "Dumbbell Curl", equipment: "dumbbell" }, { name: "Hammer Curl", equipment: "dumbbell" }, { name: "Cable Curl", equipment: "cable" }] },
  { id: "squat", label: "Squat", pattern: ["legs", "full"], compound: true, options: [{ name: "Back Squat", equipment: "barbell" }, { name: "Goblet Squat", equipment: "dumbbell" }, { name: "Leg Press", equipment: "machine" }, { name: "Front Squat", equipment: "barbell" }] },
  { id: "hinge", label: "Hinge", pattern: ["legs", "full"], compound: true, options: [{ name: "Romanian Deadlift", equipment: "barbell" }, { name: "Dumbbell Romanian Deadlift", equipment: "dumbbell" }, { name: "Hip Thrust", equipment: "barbell" }, { name: "Kettlebell Swing", equipment: "dumbbell" }] },
  { id: "lunge", label: "Single-leg", pattern: ["legs"], compound: true, options: [{ name: "Walking Lunge", equipment: "dumbbell" }, { name: "Lateral Lunge", equipment: "bodyweight" }, { name: "Bulgarian Split Squat", equipment: "dumbbell" }, { name: "Step-up", equipment: "dumbbell" }] },
  { id: "ham", label: "Hamstring curl", pattern: ["legs"], compound: false, options: [{ name: "Lying Leg Curl", equipment: "machine" }, { name: "Seated Leg Curl", equipment: "machine" }, { name: "Nordic Curl", equipment: "bodyweight" }] },
  { id: "calf", label: "Calves", pattern: ["legs"], compound: false, options: [{ name: "Standing Calf Raise", equipment: "machine" }, { name: "Seated Calf Raise", equipment: "machine" }, { name: "Single-leg Calf Raise", equipment: "bodyweight" }] },
  { id: "core", label: "Core", pattern: ["full"], compound: false, options: [{ name: "Plank", equipment: "bodyweight" }, { name: "Dead Bug", equipment: "bodyweight" }, { name: "Pallof Press", equipment: "cable" }] },
];

/** The movements in each session, in order. A full-body session takes one from each of five patterns. */
export const SESSION_MOVES: Record<PatternKey, string[]> = {
  push: ["h_press", "v_press", "chest_iso", "triceps"],
  pull: ["v_pull", "row", "rear", "biceps"],
  legs: ["squat", "hinge", "lunge", "ham", "calf"],
  full: ["squat", "h_press", "row", "hinge", "core"],
};

export const movementById = (id: string) => MOVEMENTS.find((m) => m.id === id);
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The movement an exercise belongs to, by name. Null for a lift the catalog doesn't know. */
export function movementOf(name: string): Movement | null {
  const n = norm(name);
  return MOVEMENTS.find((m) => m.options.some((o) => norm(o.name) === n)) ?? null;
}

/** Other exercises for the same movement, same equipment first. */
export function alternativesFor(name: string, library: Record<string, string[]> = {}): string[] {
  const m = movementOf(name);
  if (!m) return [];
  const here = m.options.find((o) => norm(o.name) === norm(name))?.equipment;
  const own = (library[m.id] ?? []).filter((x) => norm(x) !== norm(name));
  const stock = [...m.options].filter((o) => norm(o.name) !== norm(name)).sort((a, b) => Number(b.equipment === here) - Number(a.equipment === here)).map((o) => o.name);
  return [...new Set([...own, ...stock])];
}

/** The exercise to use for a movement: the user's first choice, otherwise the catalog default, then any remembered swap. */
export function chooseExercise(moveId: string, library: Record<string, string[]>, subs: Record<string, string>): string {
  const m = movementById(moveId)!;
  const base = library[moveId]?.[0] ?? m.options[0].name;
  return subs[base] ?? base;
}

export type { Exercise };

/** Reads the library form: one `lib_<movement>` field per movement, exercises separated by commas or new lines, first choice first. */
export function parseLibrary(fd: FormData): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const m of MOVEMENTS) {
    const names = String(fd.get(`lib_${m.id}`) ?? "")
      .split(/[,\n]/)
      .map((x) => x.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 8);
    if (names.length) out[m.id] = [...new Set(names)];
  }
  return out;
}
