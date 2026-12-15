import { describe, expect, it } from "vitest";
import { allBrowseExercises, BROWSE, byGear, gearOf } from "./exercise-browse";
import { STAPLES } from "./quick-start";

describe("exercise browse tree", () => {
  it("has Push, Pull, Legs and Core, each with muscles and example lifts", () => {
    expect(BROWSE.map((g) => g.id)).toEqual(["push", "pull", "legs", "core"]);
    for (const g of BROWSE) {
      expect(g.muscles.length).toBeGreaterThan(1);
      for (const m of g.muscles) expect(m.exercises.length).toBeGreaterThan(1);
    }
  });
  it("lists no exercise twice", () => {
    const all = BROWSE.flatMap((g) => g.muscles.flatMap((m) => m.exercises.map((e) => e.name.toLowerCase())));
    expect(new Set(all).size).toBe(all.length);
  });
  it("offers at least a dozen lifts per Push, Pull and Legs group", () => {
    for (const g of BROWSE.filter((x) => x.id !== "core")) expect(g.muscles.reduce((n, x) => n + x.exercises.length, 0)).toBeGreaterThanOrEqual(20);
  });
  it("tags free weights, machines, cables and bodyweight", () => {
    expect(gearOf("Bench Press")).toBe("free");
    expect(gearOf("Leg Press")).toBe("machine");
    expect(gearOf("Lat Pulldown")).toBe("cable");
    expect(gearOf("Pull-ups")).toBe("body");
    expect(gearOf("Something Unknown")).toBeNull();
  });
  it("groups a muscle's lifts by gear in a fixed order", () => {
    const chest = BROWSE[0].muscles[0];
    expect(byGear(chest.exercises).map((g) => g.label)).toEqual(["Free weight", "Machine", "Cable", "Bodyweight"]);
  });
  it("covers every staple, so nothing the old list offered is lost", () => {
    const have = new Set(allBrowseExercises().map((n) => n.toLowerCase()));
    for (const s of STAPLES) expect(have.has(s.toLowerCase())).toBe(true);
  });
});
