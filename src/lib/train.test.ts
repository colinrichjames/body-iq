import { describe, expect, it } from "vitest";
import { pickSteps, planCounts, sessionSummary } from "./train";

describe("train helpers", () => {
  it("never reports missing steps as zero", () => {
    expect(pickSteps([], "2026-12-04")).toBeNull();
    expect(pickSteps([{ day: "2026-12-04", steps: null }], "2026-12-04")).toBeNull();
  });
  it("uses today's steps, else the newest earlier value marked stale", () => {
    expect(pickSteps([{ day: "2026-12-04", steps: 4200 }], "2026-12-04")).toEqual({ value: 4200, stale: false });
    expect(pickSteps([{ day: "2026-12-01", steps: 900 }, { day: "2026-12-03", steps: 7000 }], "2026-12-04")).toEqual({ value: 7000, stale: true });
  });
  it("counts plan sessions without the skipped ones", () => {
    expect(planCounts([{ status: "completed" }, { status: "planned" }, { status: "skipped" }, { status: "completed" }])).toEqual({ done: 2, planned: 3 });
  });
  it("summarises by exercises, else distance and duration", () => {
    const base = { sport: "strength", structure: null, planned_distance_km: null, planned_duration_min: null, distance_unit: "mi" } as const;
    expect(sessionSummary({ ...base, structure: { exercises: [{ name: "a" }, { name: "b" }] } })).toBe("2 exercises");
    expect(sessionSummary({ ...base, sport: "run", planned_distance_km: 8.04672, planned_duration_min: 50 })).toContain("50 min");
    expect(sessionSummary(base)).toBe("Strength");
  });
});
