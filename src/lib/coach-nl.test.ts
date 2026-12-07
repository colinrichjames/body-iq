import { describe, expect, it } from "vitest";
import { estimateDish, inferMeal, parseMealRequest, parseWorkoutRequest, servingsFor, splitFoods } from "./coach-nl";

const today = "2026-12-04";

describe("parseMealRequest", () => {
  it("parses 'add a meal to today: two eggs and oatmeal'", () => {
    const r = parseMealRequest("Add a meal to today: two eggs and oatmeal", {
      today,
    })!;
    expect(r.day).toBe(today);
    expect(r.meal).toBeNull();
    expect(r.parts.map((p) => [p.qty, p.name])).toEqual([
      [2, "eggs"],
      [1, "oatmeal"],
    ]);
  });
  it("parses 'log my lunch: chicken bowl and a shake'", () => {
    const r = parseMealRequest("Log my lunch: chicken bowl and a shake", {
      today,
    })!;
    expect(r.meal).toBe("lunch");
    expect(r.parts.map((p) => [p.qty, p.name])).toEqual([
      [1, "chicken bowl"],
      [1, "shake"],
    ]);
  });
  it("parses sentences and amounts", () => {
    const r = parseMealRequest("I had 200 g chicken and 1 cup rice for dinner", { today })!;
    expect(r.meal).toBe("dinner");
    expect(r.parts[0]).toMatchObject({ qty: 200, unit: "g", name: "chicken" });
    expect(r.parts[1]).toMatchObject({ qty: 1, unit: "cup", name: "rice" });
  });
  it("ignores things that are not food logging", () => {
    expect(parseMealRequest("add a workout: squats 4x5", { today })).toBeNull();
    expect(parseMealRequest("log 500 calories for lunch", { today })).toBeNull();
    expect(parseMealRequest("log my weight 180 lb", { today })).toBeNull();
    expect(parseMealRequest("what did I eat", { today })).toBeNull();
  });
});

describe("meal helpers", () => {
  it("infers the slot from the hour", () => {
    expect([8, 12, 15.5, 19, 23].map(inferMeal)).toEqual(["breakfast", "lunch", "snack", "dinner", "snack"]);
  });
  it("scales servings", () => {
    expect(servingsFor({ qty: 200, unit: "g" }, "100 g")).toBe(2);
    expect(servingsFor({ qty: 2, unit: null }, "1 large")).toBe(2);
    expect(servingsFor({ qty: 1, unit: "cup" }, "1/2 cup (40 g)")).toBe(2);
  });
  it("estimates dishes and labels them", () => {
    expect(estimateDish("chicken bowl")!.name).toContain("estimate");
    expect(estimateDish("banana")).toBeNull();
  });
  it("splits lists", () => expect(splitFoods("a banana, 2 slices of toast + coffee").map((p) => p.name)).toEqual(["banana", "toast", "coffee"]));
});

describe("parseWorkoutRequest", () => {
  it("parses lifts with sets x reps and a kg load, defaults the rest", () => {
    const r = parseWorkoutRequest("Add a workout: squats 4×5 at 60 kg, then rows", { today });
    expect(r).toMatchObject({ kind: "lift", date: today });
    if (!r || !("lifts" in r)) throw new Error("expected lifts");
    expect(r.lifts[0]).toMatchObject({
      name: "Back Squat",
      sets: 4,
      reps: 5,
      weightLb: 132.3,
    });
    expect(r.lifts[1]).toMatchObject({
      name: "Barbell Row",
      sets: 3,
      reps: 8,
      weightLb: null,
    });
    expect(r.assumptions.join(" ")).toContain("Barbell Row: no sets x reps given");
  });
  it("parses cardio", () => {
    expect(parseWorkoutRequest("add a 5k run tomorrow", { today })).toMatchObject({
      kind: "cardio",
      sport: "run",
      km: 5,
      date: "2026-12-05",
    });
    expect(parseWorkoutRequest("add a swim", { today })).toMatchObject({
      kind: "cardio",
      sport: "swim",
      minutes: 30,
    });
  });
  it("asks once when there is nothing in the workout", () => {
    expect(parseWorkoutRequest("add a workout", { today })).toHaveProperty("ask");
  });
  it("is not triggered by food", () => expect(parseWorkoutRequest("add two eggs to breakfast", { today })).toBeNull());
});
