import { describe, expect, it } from "vitest";
import { GUIDES, demoUrl, findGuide, guidesIn } from "./exercise-guide";

describe("exercise guide", () => {
  it("every guide has real content", () => {
    for (const g of GUIDES) {
      expect(g.steps.length, g.id).toBeGreaterThanOrEqual(2);
      expect(g.cues.length, g.id).toBeGreaterThanOrEqual(1);
      expect(g.mistakes.length, g.id).toBeGreaterThanOrEqual(1);
      expect(g.summary.length, g.id).toBeGreaterThan(20);
    }
    expect(new Set(GUIDES.map((g) => g.id)).size).toBe(GUIDES.length);
  });

  it("finds a guide for every exercise and block name the app's plans use", () => {
    const names = ["Back Squat", "Bent-Over Row (dumbbell)", "Cool-down", "Dumbbell Bench Press", "Dumbbell Fly", "Dumbbell Row", "Goblet Squat", "Lat Pulldown", "Lateral Lunge", "Lying Leg Curl", "Plank", "Preacher Curl", "Push-up", "Romanian Deadlift", "Rope Pulldown", "Round x3", "Seated Row", "Standing Calf Raise", "Tricep Extension", "Walking Lunge", "Warm-up", "Run 1", "SkiErg", "Sled Push", "Sled Pull", "Burpee Broad Jumps", "Row", "Farmers Carry", "Sandbag Lunges", "Wall Balls", "Run: Tempo", "Run: Easy + strides", "Run: Race-pace intervals", "Run: Sharpener"];
    for (const n of names) expect(findGuide(n), n).not.toBeNull();
  });

  it("picks the specific guide, not a look-alike", () => {
    expect(findGuide("Bent-Over Row (dumbbell)")?.id).toBe("db_row");
    expect(findGuide("Seated Row")?.id).toBe("seated_row");
    expect(findGuide("Row")?.id).toBe("rowing");
    expect(findGuide("Rope Pulldown")?.id).toBe("straight_arm");
    expect(findGuide("Lat Pulldown")?.id).toBe("lat_pulldown");
    expect(findGuide("Lying Leg Curl")?.id).toBe("leg_curl");
    expect(findGuide("Preacher Curl")?.id).toBe("curl");
    expect(findGuide("Burpee Broad Jumps")?.id).toBe("burpee_broad_jump");
    expect(findGuide("Run: Easy + strides")?.id).toBe("easy_run");
    expect(findGuide("Run: Tempo")?.id).toBe("tempo");
    expect(findGuide("Run: Race-pace intervals")?.id).toBe("race_run");
  });

  it("returns null for names it doesn't know", () => {
    expect(findGuide("Turkish get-up")).toBeNull();
    expect(findGuide("")).toBeNull();
  });

  it("lists the stations named inside a block's detail", () => {
    const g = guidesIn("SkiErg 500 m, Sled push 25 m x2, Burpee broad jumps 40 m, Row 500 m, Farmers carry 100 m, Wall balls 30. Rest 60 s");
    expect(g.map((x) => x.id).sort()).toEqual(["burpee_broad_jump", "farmers_carry", "skierg", "sled_push", "wall_balls"].sort());
  });

  it("builds a safe demo link", () => {
    expect(demoUrl("Back squat")).toBe("https://www.youtube.com/results?search_query=Back%20squat%20proper%20form%20how%20to");
    expect(demoUrl("a&b=c")).not.toContain("a&b");
  });
});
