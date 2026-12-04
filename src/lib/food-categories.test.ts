import { describe, expect, it } from "vitest";
import { foodProblem } from "./food";
import { builtinFood, CATEGORIES, CATEGORY_KEYS, categoryFromTags, findInCategory, PRODUCE } from "./food-categories";

describe("built-in food lists", () => {
  it("has produce, meat and grains, each with the groups it declares", () => {
    expect(CATEGORY_KEYS).toEqual(["produce", "meat", "grains"]);
    for (const k of CATEGORY_KEYS) {
      const c = CATEGORIES[k];
      expect(c.items.length, k).toBeGreaterThanOrEqual(15);
      expect(new Set(c.items.map((x) => x.group)), k).toEqual(new Set(c.groups));
      expect(new Set(c.items.map((x) => x.name)).size, k).toBe(c.items.length);
    }
    expect(PRODUCE.length).toBeGreaterThanOrEqual(50);
  });

  it("every item passes the food sanity checks and has a serving", () => {
    for (const k of CATEGORY_KEYS)
      for (const x of CATEGORIES[k].items) {
        expect(foodProblem(builtinFood(x)), `${k}: ${x.name}`).toBeNull();
        expect(x.serving.length).toBeGreaterThan(0);
        expect(x.grams).toBeGreaterThan(0);
      }
  });

  it("finds by name in the chosen category only, closest match first, and returns everything for a blank query", () => {
    expect(findInCategory("produce", "banana")[0].name).toBe("Banana");
    expect(findInCategory("meat", "chicken").map((x) => x.name)).toEqual(expect.arrayContaining(["Chicken breast, cooked", "Chicken thigh, cooked, no skin"]));
    expect(findInCategory("meat", "banana")).toEqual([]);
    expect(findInCategory("grains", "rice").map((x) => x.name)).toEqual(expect.arrayContaining(["White rice, cooked", "Brown rice, cooked", "Rice cake"]));
    expect(findInCategory("grains", "")).toHaveLength(CATEGORIES.grains.items.length);
    expect(findInCategory("produce", "zzz")).toEqual([]);
    const pea = findInCategory("produce", "pea").map((x) => x.name);
    expect(pea[0]).toMatch(/^Pea/);
  });

  it("computes meat and grain values from per-100 g numbers", () => {
    const chicken = CATEGORIES.meat.items.find((x) => x.name === "Chicken breast, cooked")!;
    expect(chicken).toMatchObject({ grams: 113, calories: 186, protein_g: 35 });
    const rice = CATEGORIES.grains.items.find((x) => x.name === "White rice, cooked")!;
    expect(rice.calories).toBe(205);
  });

  it("turns an item into a built-in Food with its serving and grams", () => {
    expect(builtinFood(PRODUCE[1])).toMatchObject({ source: "builtin", name: "Banana", servingLabel: "1 medium (118 g)", calories: 105, brand: null });
  });
});

describe("categoryFromTags", () => {
  it("sorts fresh items into produce, meat or grains", () => {
    expect(categoryFromTags(["en:plant-based-foods", "en:fruits", "en:bananas"])).toBe("produce");
    expect(categoryFromTags(["en:vegetables"])).toBe("produce");
    expect(categoryFromTags(["en:meats", "en:poultry"])).toBe("meat");
    expect(categoryFromTags(["en:fishes"])).toBe("meat");
    expect(categoryFromTags(["en:cereals-and-their-products", "en:rices"])).toBe("grains");
  });
  it("rejects processed items even when they carry a category tag", () => {
    expect(categoryFromTags(["en:fruits", "en:juices"])).toBeUndefined();
    expect(categoryFromTags(["en:vegetables", "en:frozen-foods"])).toBeUndefined();
    expect(categoryFromTags(["en:meats", "en:sausages"])).toBeUndefined();
    expect(categoryFromTags(["en:cereals", "en:biscuits"])).toBeUndefined();
  });
  it("is undefined for no tags or odd input", () => {
    expect(categoryFromTags(undefined)).toBeUndefined();
    expect(categoryFromTags([])).toBeUndefined();
    expect(categoryFromTags("en:fruits")).toBeUndefined();
    expect(categoryFromTags(["en:cheeses"])).toBeUndefined();
  });
});

describe("uncooked (dry) grains", () => {
  it("lists dry rice, pasta and Banza next to the cooked ones", () => {
    const names = findInCategory("grains", "uncooked").map((x) => x.name);
    for (const n of ["White rice, uncooked", "Brown rice, uncooked", "Pasta, uncooked", "Banza chickpea pasta, uncooked", "Quinoa, uncooked"]) expect(names).toContain(n);
  });

  it("searching rice finds both the cooked and the dry entries", () => {
    const names = findInCategory("grains", "white rice").map((x) => x.name);
    expect(names).toEqual(expect.arrayContaining(["White rice, cooked", "White rice, uncooked"]));
  });

  it("dry values are per dry serving: 1/4 cup white rice is about 164 cal, Banza 2 oz is 190 cal / 11 g protein", () => {
    const rice = findInCategory("grains", "white rice, uncooked")[0];
    expect(rice.calories).toBe(164);
    const banza = findInCategory("grains", "banza")[0];
    expect(banza).toMatchObject({ calories: 190, protein_g: 11, carbs_g: 35, fat_g: 3.5 });
    expect(foodProblem(builtinFood(banza))).toBeNull();
  });
});
