import { describe, expect, it } from "vitest";
import { buildSteps, REST_BETWEEN_EXERCISES, REST_BETWEEN_SETS } from "./steps";
import { generatePlan } from "./plan";
import type { Workout } from "./types";

const w = (structure: Workout["structure"]) => ({ structure }) as Workout;

describe("rest defaults", () => {
  it("is 60 s between sets and 90 s between exercises", () => {
    expect(REST_BETWEEN_SETS).toBe(60);
    expect(REST_BETWEEN_EXERCISES).toBe(90);
    const steps = buildSteps(w({ exercises: [{ name: "A", sets: 2, reps: 5 }, { name: "B", sets: 2, reps: 5 }] }));
    expect(steps.map((s) => s.restAfter)).toEqual([60, 90, 60, 0]);
  });

  it("a rest you set on the workout still wins between sets, and never goes below 90 between exercises", () => {
    const steps = buildSteps(w({ rest_sec: 45, exercises: [{ name: "A", sets: 2, reps: 5 }, { name: "B", sets: 1, reps: 5 }] }));
    expect(steps.map((s) => s.restAfter)).toEqual([45, 90, 0]);
    const long = buildSteps(w({ rest_sec: 120, exercises: [{ name: "A", sets: 2, reps: 5 }, { name: "B", sets: 1, reps: 5 }] }));
    expect(long.map((s) => s.restAfter)).toEqual([120, 120, 0]);
  });

  it("a rest you set on one exercise applies to that exercise only", () => {
    const steps = buildSteps(w({ exercises: [{ name: "A", sets: 2, reps: 5, rest_sec: 150 }, { name: "B", sets: 2, reps: 5 }] }));
    expect(steps.map((s) => s.restAfter)).toEqual([150, 150, 60, 0]);
  });

  it("generated strength plans no longer pin their own rest, so the standard applies", () => {
    const sessions = generatePlan({ raceType: "hyrox_single", raceName: "Test", raceDate: "2027-05-15", startDate: "2026-12-01", priority: "A" });
    const strength = sessions.filter((s) => s.title.startsWith("Strength"));
    expect(strength.length).toBeGreaterThan(0);
    for (const s of strength) expect(s.structure?.rest_sec).toBeUndefined();
  });
});
