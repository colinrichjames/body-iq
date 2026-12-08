import { describe, expect, it } from "vitest";
import { adjustEndurance, adjustStrength, withAdjustment } from "./effort-adjust";
import { alternativesFor, chooseExercise, movementOf } from "./exercise-catalog";
import type { HistSession } from "./progression";

const hist = (weight: number, reps: number, rpe: number | null): Record<string, HistSession[]> => ({ "Dumbbell Bench Press": [{ date: "2027-03-01", sets: Array.from({ length: 4 }, () => ({ weight, reps, rpe })) }] });
const bench = { exercises: [{ name: "Dumbbell Bench Press", sets: 4, reps: 8 }] };

describe("effort feedback", () => {
  it("too easy goes up a step and says why", () => {
    const r = adjustStrength(bench, hist(60, 8, 8), "easy");
    expect(r.structure.exercises![0].weight_lb).toBeGreaterThan(60);
    expect(r.structure.exercises![0].note).toMatch(/^\+\d+(\.\d)? lb — last time was 'too easy' at 60$/);
  });

  it("too hard comes down a step", () => {
    const r = adjustStrength(bench, hist(60, 6, 9.5), "hard");
    expect(r.structure.exercises![0].weight_lb).toBeLessThan(60);
    expect(r.structure.exercises![0].note).toContain("'too hard' at 60");
  });

  it("about right keeps the normal progression, with the rating in the note", () => {
    const r = adjustStrength(bench, hist(60, 8, 8), "right");
    expect(r.structure.exercises![0].note).toContain("'about right' at 60");
  });

  it("endurance: +10% after too easy, -10% after too hard, warm-up and cool-down untouched", () => {
    const w = { planned_duration_min: 60, structure: { blocks: [{ name: "Warm-up", detail: "", minutes: 10 }, { name: "Main set", detail: "", minutes: 40 }, { name: "Cool-down", detail: "", minutes: 10 }] } };
    const up = adjustEndurance(w, "easy")!;
    expect(up.minutes).toBe(65);
    expect(up.structure!.blocks!.map((b) => b.minutes)).toEqual([10, 45, 10]);
    expect(adjustEndurance(w, "hard")!.minutes).toBe(55);
    expect(adjustEndurance(w, "right")!.delta).toBe(0);
  });

  it("replaces an earlier adjustment line instead of stacking", () => {
    const once = withAdjustment("Tempo run — raises threshold", "+5 min — last time was 'too easy'");
    expect(withAdjustment(once, "-5 min — last time was 'too hard'")).toBe("Tempo run — raises threshold · Adjusted: -5 min — last time was 'too hard'");
  });
});

describe("exercise substitution", () => {
  it("offers same-movement alternatives with the same equipment first", () => {
    const alts = alternativesFor("Dumbbell Bench Press");
    expect(alternativesFor("Incline Dumbbell Press")[0]).toBe("Dumbbell Shoulder Press");
    expect(alts).not.toContain("Dumbbell Bench Press");
    expect(alts).toContain("Machine Chest Press");
    expect(alts.every((a) => movementOf(a)?.id === "h_press")).toBe(true);
  });

  it("remembers a swap for future generation, and the user's own exercise comes first", () => {
    expect(chooseExercise("h_press", {}, { "Dumbbell Bench Press": "Machine Chest Press" })).toBe("Machine Chest Press");
    expect(chooseExercise("h_press", { h_press: ["Barbell Bench Press"] }, {})).toBe("Barbell Bench Press");
  });
});
