import { describe, expect, it } from "vitest";
import { sessionOverview, splitTitle } from "./session-overview";
import type { Workout } from "./types";

const mk = (o: Partial<Workout>) => ({ id: "w1", title: "Session", sport: "strength", status: "planned", description: null, planned_duration_min: 45, planned_distance_km: null, structure: null, ...o }) as Workout;

describe("sessionOverview", () => {
  it("lists the first five exercises and counts the rest", () => {
    const exercises = ["A", "B", "C", "D", "E", "F", "G"].map((name) => ({ name, sets: 3, reps: 8 }));
    const o = sessionOverview(mk({ structure: { exercises } }));
    expect(o.lines).toHaveLength(5);
    expect(o.lines[0]).toBe("A: 3 x 8");
    expect(o.more).toBe(2);
    expect(o.facts).toContain("45 min");
    expect(o.start).toBe("Start workout");
    expect(o.rest).not.toBeNull();
  });

  it("shows weight and seconds", () => {
    const o = sessionOverview(mk({ structure: { exercises: [{ name: "Squat", sets: 4, reps: 5, weight_lb: 185 }, { name: "Plank", sets: 3, seconds: 45 }] } }));
    expect(o.lines).toEqual(["Squat: 4 x 5 @ 185 lb", "Plank: 3 x 45 s"]);
  });

  it("uses a clipped description when there is no structure and offers a timer", () => {
    const o = sessionOverview(mk({ description: "Easy aerobic ".repeat(30) }));
    expect(o.lines).toEqual([]);
    expect(o.blurb!.length).toBeLessThanOrEqual(180);
    expect(o.start).toBe("Start timer");
  });

  it("resumes an in-progress session and offers no start for a finished one", () => {
    expect(sessionOverview(mk({ status: "in_progress" })).start).toBe("Resume");
    expect(sessionOverview(mk({ status: "completed" })).start).toBeNull();
    expect(sessionOverview(mk({ status: "skipped" })).start).toBeNull();
  });

  it("shows pace for a planned run with a distance", () => {
    const o = sessionOverview(mk({ sport: "run", title: "Easy run", planned_duration_min: 40, planned_distance_km: 6.437376 }));
    expect(o.pace).toMatch(/^Pace /);
    expect(o.facts.join(" ")).toContain("4 mi");
  });
});

describe("splitTitle", () => {
  it("drops the sport prefix so it isn't said twice", () => {
    expect(splitTitle("strength", "Strength: Push")).toEqual({ type: "Strength", name: "Push" });
    expect(splitTitle("hyrox", "Hyrox: Station skills")).toEqual({ type: "HYROX", name: "Station skills" });
    expect(splitTitle("run", "Run: Easy + strides")).toEqual({ type: "Run", name: "Easy + strides" });
    expect(splitTitle("strength", "Strength: Full Body A (circuit)").name).toBe("Full Body A (circuit)");
  });
  it("keeps the whole title when it doesn't start with the sport", () => {
    expect(splitTitle("swim", "Pool laps")).toEqual({ type: "Swim", name: "Pool laps" });
    expect(splitTitle("bike", "Run: oddly named")).toEqual({ type: "Bike", name: "Run: oddly named" });
    expect(splitTitle("other", "Rowing")).toEqual({ type: "Other", name: "Rowing" });
  });
});
