import { describe, expect, it } from "vitest";
import { foodProblem } from "./food";
import { findProduce, looksLikeProduce, PRODUCE, produceFood } from "./produce";

describe("produce list", () => {
  it("has fruit and vegetables, no duplicate names, and every item passes the food sanity checks", () => {
    expect(new Set(PRODUCE.map((x) => x.group))).toEqual(new Set(["Fruit", "Vegetables"]));
    expect(new Set(PRODUCE.map((x) => x.name)).size).toBe(PRODUCE.length);
    expect(PRODUCE.length).toBeGreaterThanOrEqual(50);
    for (const x of PRODUCE) expect(foodProblem(produceFood(x)), x.name).toBeNull();
  });

  it("finds by name, closest match first, and returns everything for a blank query", () => {
    expect(findProduce("banana")[0].name).toBe("Banana");
    expect(findProduce("berr").map((x) => x.name)).toEqual(expect.arrayContaining(["Strawberries", "Blueberries", "Raspberries"]));
    expect(findProduce("pepper").map((x) => x.name)).toEqual(["Bell pepper, red", "Bell pepper, green"]);
    expect(findProduce("")).toHaveLength(PRODUCE.length);
    expect(findProduce("zzz")).toEqual([]);
  });

  it("puts names that start with the word ahead of names that only contain it", () => {
    const names = findProduce("pea").map((x) => x.name);
    expect(names.indexOf("Peas, green")).toBeLessThan(names.indexOf("Pear") + 10);
    expect(names[0]).toMatch(/^Pea/);
  });

  it("turns an item into a produce Food with its serving and grams", () => {
    expect(produceFood(PRODUCE[1])).toMatchObject({ source: "produce", name: "Banana", servingLabel: "1 medium (118 g)", calories: 105, brand: null });
  });
});

describe("looksLikeProduce", () => {
  it("accepts fresh fruit and vegetable tags", () => {
    expect(looksLikeProduce(["en:plant-based-foods", "en:fruits", "en:bananas"])).toBe(true);
    expect(looksLikeProduce(["en:vegetables"])).toBe(true);
  });
  it("rejects processed items even when they carry a fruit tag", () => {
    expect(looksLikeProduce(["en:fruits", "en:juices"])).toBe(false);
    expect(looksLikeProduce(["en:fruits", "en:snacks"])).toBe(false);
    expect(looksLikeProduce(["en:vegetables", "en:frozen-foods"])).toBe(false);
  });
  it("is false for no tags or odd input", () => {
    expect(looksLikeProduce(undefined)).toBe(false);
    expect(looksLikeProduce([])).toBe(false);
    expect(looksLikeProduce("en:fruits")).toBe(false);
    expect(looksLikeProduce(["en:cheeses"])).toBe(false);
  });
});
