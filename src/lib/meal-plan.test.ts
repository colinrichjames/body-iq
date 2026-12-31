import { describe, expect, it } from "vitest";
import { copyWeek, groceryFromCoverage, planFlags, prepList, suggestPrepDay, weekCoverage, type PlannedMeal } from "./meal-plan";
import type { PantryItem } from "./pantry";
import type { SavedFood } from "./meals";
import type { WorkDay } from "./day-plan";

const it1 = (name: string, qty: number, extra: Partial<PantryItem> = {}): PantryItem => ({ id: name, name, brand: null, location: "pantry", qty, status: "in_stock", use_by: null, staple: false, section: "pantry", serving_label: "1 serving", barcode: null, calories: 100, protein_g: 10, carbs_g: 10, fat_g: 1, ...extra });
const pm = (id: string, day: string, meal: PlannedMeal["meal"], key: string, servings = 1, prep = false): PlannedMeal => ({ id, day, meal, key, name: key, servings, prep });
const today = "2026-12-30";
const pantry = [it1("Chicken breast", 3), it1("White rice", 4), it1("Spinach", 1, { use_by: "2026-12-31" })];
const saved: SavedFood[] = [];

describe("weekCoverage", () => {
  it("adds up servings across meals and finds the shortfall", () => {
    const meals = [pm("a", "2026-12-31", "dinner", "idea:chicken-rice"), pm("b", "2027-01-01", "dinner", "idea:chicken-rice"), pm("c", "2027-01-02", "dinner", "idea:chicken-rice")];
    const c = weekCoverage({ meals, saved, pantry, today });
    const chicken = c.needs.find((n) => n.name === "Chicken breast")!;
    expect(chicken.need).toBe(4.5);
    expect(chicken.short).toBe(1.5);
    expect(c.needs.find((n) => n.name === "White rice")!.short).toBe(0);
  });
  it("multiplies by planned servings", () => {
    const c = weekCoverage({ meals: [pm("a", "2026-12-31", "dinner", "idea:chicken-rice", 2)], saved, pantry, today });
    expect(c.needs.find((n) => n.name === "Chicken breast")!.need).toBe(3);
  });
  it("lists ingredients the pantry lacks once", () => {
    const meals = [pm("a", "2026-12-31", "dinner", "idea:salmon-rice"), pm("b", "2027-01-01", "dinner", "idea:salmon-rice")];
    const c = weekCoverage({ meals, saved, pantry, today });
    expect(c.missing.map((m) => m.name).sort()).toEqual(["Broccoli", "Salmon"]);
  });
  it("counts extras such as session fuel", () => {
    const c = weekCoverage({ meals: [], saved, pantry, today, extras: [{ pantryId: "White rice", name: "White rice", servings: 6 }] });
    expect(c.needs[0].short).toBe(2);
  });
  it("an out item has nothing on hand", () => {
    const c = weekCoverage({ meals: [pm("a", "2026-12-31", "dinner", "idea:chicken-rice")], saved, pantry: [it1("Chicken breast", 3, { status: "out" }), it1("White rice", 4)], today });
    expect(c.needs.find((n) => n.name === "Chicken breast")).toBeUndefined();
    expect(c.missing.map((m) => m.name)).toContain("Chicken");
  });
  it("flags a meal that no longer exists, and an empty plan is fully covered", () => {
    expect(weekCoverage({ meals: [pm("a", "2026-12-31", "dinner", "saved:zzz")], saved, pantry, today }).gone).toHaveLength(1);
    expect(weekCoverage({ meals: [], saved, pantry, today }).pct).toBe(100);
  });
});

describe("groceryFromCoverage", () => {
  it("rounds shortfalls up and adds missing foods", () => {
    const meals = [pm("a", "2026-12-31", "dinner", "idea:chicken-rice", 3), pm("b", "2027-01-01", "dinner", "idea:salmon-rice")];
    const g = groceryFromCoverage(weekCoverage({ meals, saved, pantry, today }));
    expect(g).toContainEqual({ name: "Chicken breast", qty: 2 });
    expect(g.find((x) => x.name === "Salmon")?.qty).toBe(1);
  });
});

describe("planFlags", () => {
  const days = ["2026-12-30", "2026-12-31", "2027-01-01"];
  it("flags a training day without dinner, shortfalls with a fix, and unused use-soon food", () => {
    const meals = [pm("a", "2026-12-31", "dinner", "idea:chicken-rice", 3)];
    const coverage = weekCoverage({ meals, saved, pantry, today });
    const f = planFlags({ days, meals, coverage, pantry, today, training: { "2027-01-01": 120 } });
    expect(f.some((x) => x.text.includes("no dinner planned"))).toBe(true);
    expect(f.some((x) => x.fix === "grocery" && x.text.includes("Chicken"))).toBe(true);
    expect(f.some((x) => x.text.includes("Spinach"))).toBe(true);
  });
  it("ignores past days", () => {
    const f = planFlags({ days, meals: [], coverage: weekCoverage({ meals: [], saved, pantry, today }), pantry, today, training: { "2026-12-30": 0, "2026-12-29": 200 } });
    expect(f.filter((x) => x.text.includes("dinner"))).toEqual([]);
  });
});

describe("prepList", () => {
  it("lists each prepped meal once with total servings and ingredients", () => {
    const meals = [pm("a", "2026-12-31", "dinner", "idea:chicken-rice", 1, true), pm("b", "2027-01-01", "lunch", "idea:chicken-rice", 2, true), pm("c", "2027-01-02", "dinner", "idea:salmon-rice", 1, false)];
    const p = prepList({ meals, saved, pantry, today });
    expect(p).toHaveLength(1);
    expect(p[0].servings).toBe(3);
    expect(p[0].lines).toContain("4.5 × Chicken breast");
  });
});

describe("suggestPrepDay", () => {
  const wd = (mode: WorkDay["mode"]): WorkDay => ({ mode, start: null, end: null, commute: 0 });
  it("picks a free WFH/Off day with the least training, Sunday on ties", () => {
    const days = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
    const work = { "2026-12-31": wd("office"), "2027-01-01": wd("wfh"), "2027-01-02": wd("off"), "2027-01-03": wd("off") };
    expect(suggestPrepDay({ days, work, training: { "2027-01-01": 30, "2027-01-02": 240 }, today })).toBe("2027-01-03");
  });
  it("is null with no free day", () => {
    expect(suggestPrepDay({ days: ["2026-12-31"], work: { "2026-12-31": wd("office") }, training: {}, today })).toBeNull();
  });
});

describe("copyWeek", () => {
  const add = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  it("moves each meal seven days on", () => {
    const rows = copyWeek([pm("a", "2026-12-28", "dinner", "idea:chicken-rice", 2, true)], add, []);
    expect(rows).toEqual([{ day: "2027-01-04", meal: "dinner", key: "idea:chicken-rice", name: "idea:chicken-rice", servings: 2, prep: true }]);
  });
  it("copies nothing over a week that already has meals", () => {
    expect(copyWeek([pm("a", "2026-12-28", "dinner", "k")], add, [pm("b", "2027-01-04", "dinner", "k")])).toEqual([]);
  });
});
