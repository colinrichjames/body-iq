import { describe, expect, it } from "vitest";
import { allBrowseExercises, BROWSE } from "./exercise-browse";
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
    const all = BROWSE.flatMap((g) => g.muscles.flatMap((m) => m.exercises.map((e) => e.toLowerCase())));
    expect(new Set(all).size).toBe(all.length);
  });
  it("covers every staple, so nothing the old list offered is lost", () => {
    const have = new Set(allBrowseExercises().map((n) => n.toLowerCase()));
    for (const s of STAPLES) expect(have.has(s.toLowerCase())).toBe(true);
  });
});
