import { describe, expect, it } from "vitest";
import { workoutShareText } from "./share-workout";

const base = { title: "Upper body strength", sport: "strength" as const, status: "planned" as const, workout_date: "2026-12-07", planned_duration_min: 55, actual_duration_min: null, planned_distance_km: null, actual_distance_km: null, structure: null, description: null };

describe("workoutShareText", () => {
  it("lists exercises with sets, reps and load", () => {
    const { text } = workoutShareText({ ...base, structure: { exercises: [{ name: "Bench Press", sets: 4, reps: 5, weight_lb: 135 }, { name: "Plank", sets: 3, seconds: 45 }] } }, "mi");
    expect(text).toBe("Upper body strength\nMon, Dec 7 · 55 min\n\n- Bench Press 4 x 5 @ 135 lb\n- Plank 3 x 45s");
  });
  it("shows distance in the user's unit and a link when given", () => {
    const { text } = workoutShareText({ ...base, title: "Long run", sport: "run", planned_distance_km: 16.09344, planned_duration_min: 95 }, "mi", "https://getting-swole.vercel.app");
    expect(text).toContain("95 min, 10 mi");
    expect(text.endsWith("\n\nhttps://getting-swole.vercel.app")).toBe(true);
  });
  it("handles circuits, blocks and plain descriptions", () => {
    expect(workoutShareText({ ...base, structure: { rounds: 3, rest_sec: 60, exercises: [{ name: "Burpees", reps: 10 }] } }, "mi").text).toContain("3 rounds, rest 60s between rounds:\n- Burpees 10");
    expect(workoutShareText({ ...base, structure: { blocks: [{ name: "Run", detail: "1 km", minutes: 6 }] } }, "mi").text).toContain("- Run: 1 km (6 min)");
    expect(workoutShareText({ ...base, description: "Easy spin, keep it chatty." }, "mi").text).toContain("Easy spin, keep it chatty.");
  });
  it("marks a finished session as done", () => {
    expect(workoutShareText({ ...base, status: "completed", actual_duration_min: 50 }, "mi").text).toContain("50 min · done");
  });
});
