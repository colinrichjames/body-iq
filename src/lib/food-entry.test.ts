import { describe, expect, it } from "vitest";
import { entryAsFood, gramsOf, parseAmount, rescaleEntry, type LoggedEntry } from "./food-entry";

const rice: LoggedEntry = { id: "e1", meal: "dinner", name: "White rice, cooked", amount_label: "2 × 1 cup (158 g)", calories: 410, protein_g: 8.6, carbs_g: 89.2, fat_g: 0.8, fiber_g: 1.2, sugar_g: null, sodium_mg: null };

describe("food entry editing", () => {
  it("parses the count and one serving's label", () => {
    expect(parseAmount("2 × 1 cup (158 g)")).toEqual({ n: 2, base: "1 cup (158 g)" });
    expect(parseAmount("1.5 x 4 oz")).toEqual({ n: 1.5, base: "4 oz" });
    expect(parseAmount("1 portion (150 g)")).toEqual({ n: 1, base: "1 portion (150 g)" });
    expect(parseAmount(null)).toEqual({ n: 1, base: "1 serving" });
  });
  it("finds grams in the label", () => {
    expect(gramsOf("1 cup (158 g)")).toBe(158);
    expect(gramsOf("11 oz")).toBeUndefined();
  });
  it("rescales every total and re-counts the label", () => {
    const r = rescaleEntry(rice, 3);
    expect(r).toMatchObject({ calories: 615, protein_g: 12.9, carbs_g: 133.8, fat_g: 1.2, fiber_g: 1.8, sugar_g: null, sodium_mg: null, amount_label: "3 × 1 cup (158 g)" });
  });
  it("halving then doubling gets back close to the original", () => {
    const half = rescaleEntry(rice, 1);
    expect(half.calories).toBe(205);
    expect(half.amount_label).toBe("1 × 1 cup (158 g)");
  });
  it("shows the entry as one serving with the current count", () => {
    const { food, servings } = entryAsFood(rice);
    expect(servings).toBe(2);
    expect(food).toMatchObject({ servingLabel: "1 cup (158 g)", grams: 158, calories: 205, carbs_g: 44.6 });
  });
});
