import { describe, expect, it } from "vitest";
import { macroCalories, macroMismatch, remainingText } from "./targets";

describe("macroCalories", () => {
  it("uses 4/4/9", () => {
    expect(macroCalories(180, 300, 70)).toBe(2550);
    expect(macroCalories(180, null, 70)).toBeNull();
  });
});

describe("macroMismatch", () => {
  it("is quiet when macros roughly match calories", () => {
    expect(macroMismatch({ calories: 2500, protein: 180, carbs: 300, fat: 65 })).toBeNull();
  });
  it("explains a real gap in plain words", () => {
    expect(macroMismatch({ calories: 2000, protein: 180, carbs: 300, fat: 70 })).toBe("Your protein, carbs and fat add up to 2,550 calories, 550 more than the 2,000 target.");
    expect(macroMismatch({ calories: 3000, protein: 150, carbs: 200, fat: 60 })).toContain("fewer than the 3,000 target");
  });
  it("says nothing when a target is missing", () => {
    expect(macroMismatch({ calories: null, protein: 180, carbs: 300, fat: 70 })).toBeNull();
    expect(macroMismatch({ calories: 2500, protein: 180, carbs: null, fat: 70 })).toBeNull();
  });
});

describe("remainingText", () => {
  it("says left or over", () => {
    expect(remainingText(2500, 2180)).toBe("320 left");
    expect(remainingText(180, 205, " g")).toBe("25 g over");
    expect(remainingText(2500, 2500)).toBe("0 left");
  });
});

import { OVER_PLAN_CAP, dayPlan, scaleMacros, targetsFor } from "./targets";
import type { Profile, Workout } from "./types";
import { COLIN_FUEL } from "./fuel-plan";

describe("scaleMacros", () => {
  it("scales all three together when protein is not locked", () => {
    expect(scaleMacros({ protein: 200, carbs: 300, fat: 80 }, 2176, false)).toEqual({ protein: 160, carbs: 240, fat: 64 });
  });
  it("keeps protein and splits the rest in the old carb:fat ratio when locked", () => {
    const m = scaleMacros({ protein: 200, carbs: 300, fat: 80 }, 2720, true);
    expect(m.protein).toBe(200);
    expect(4 * m.protein + 4 * m.carbs + 9 * m.fat).toBeGreaterThan(2700);
    expect(4 * m.protein + 4 * m.carbs + 9 * m.fat).toBeLessThan(2740);
  });
  it("never goes below zero for carbs and fat", () => {
    expect(scaleMacros({ protein: 200, carbs: 300, fat: 80 }, 600, true)).toEqual({ protein: 200, carbs: 0, fat: 0 });
  });
});

describe("dayPlan", () => {
  const prof = (o: Partial<Profile> = {}) => ({ calorie_target: 2750, protein_target_g: 200, carbs_target_g: 300, fat_target_g: 80, plan_prefs: { fuel: COLIN_FUEL }, ...o }) as unknown as Profile;
  const long = [{ workout_date: "2027-03-06", status: "planned", sport: "bike", title: "Long ride", planned_duration_min: 240 }] as unknown as Workout[];

  it("holds a heavy day to planned + 15% and says why", () => {
    const p = dayPlan("2027-03-06", long, prof());
    expect(p.calculated.calories!).toBeGreaterThan(Math.round(2750 * (1 + OVER_PLAN_CAP)));
    expect(p.today.calories).toBe(Math.round(2750 * 1.15));
    expect(p.today.protein).toBe(p.calculated.protein);
    expect(p.adjustment).toBe(p.today.calories! - 2750);
    expect(p.heldBack).toBeGreaterThan(0);
    expect(p.line).toContain("2,750 planned + 412 training = 3,162");
    expect(p.line).toContain("held to +15%");
  });
  it("lets it through when the user opts in", () => {
    const p = dayPlan("2027-03-06", long, prof({ allow_over_plan: true }));
    expect(p.today.calories).toBe(p.calculated.calories);
    expect(p.heldBack).toBe(0);
  });
  it("shows the day as calculated when no planned calories are set", () => {
    const p = dayPlan("2027-03-06", long, prof({ calorie_target: null }));
    expect(p.today.calories).toBe(p.calculated.calories);
    expect(p.line).toContain("No planned calories set");
  });
  it("targetsFor returns the capped numbers everywhere", () => {
    expect(targetsFor("2027-03-06", long, prof()).calories).toBe(3162);
  });
  it("without a fuel setup, today follows the saved day targets", () => {
    const p = dayPlan("2027-03-06", [], prof({ plan_prefs: null, rest_calorie_target: 2400 }));
    expect(p.today.calories).toBe(2400);
    expect(p.line).toContain("2,750 planned - 350 lighter day = 2,400");
  });
});
