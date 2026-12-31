import { describe, expect, it } from "vitest";
import { daysUntil, filterPantry, fitFor, groupGrocery, isUseSoon, locationFor, mealForHour, mergeGrocery, nameTokens, sameFood, sameKey, sectionFor, sortPantry, stapleSuggestions, restockSuggestions, whatCanIMake, withQty, type PantryItem } from "./pantry";
import type { MealItem, SavedFood } from "./meals";

const today = "2026-12-30";
let n = 0;
const P = (name: string, o: Partial<PantryItem> = {}): PantryItem => ({ id: `p${++n}`, name, brand: null, location: "pantry", qty: 3, status: "in_stock", use_by: null, staple: false, section: "other", serving_label: null, barcode: null, calories: null, protein_g: null, carbs_g: null, fat_g: null, ...o });
const mi = (name: string, calories = 100, protein_g = 10): MealItem => ({ name, brand: null, amount_label: null, calories, protein_g, carbs_g: 10, fat_g: 3, sodium_mg: null, sugar_g: null, fiber_g: null });
const recipe = (id: string, name: string, items: MealItem[], portions = 1): SavedFood => ({ id, kind: "recipe", name, portions, items });

describe("food names", () => {
  it("folds sizes, plurals and 'cooked'", () => {
    expect(nameTokens("Eggs, large")).toEqual(["egg"]);
    expect(nameTokens("Chicken breast (cooked)")).toEqual(["chicken", "breast"]);
  });
  it("matches a short name inside a longer one", () => {
    expect(sameFood("rice", "White rice (cooked)")).toBe(true);
    expect(sameFood("milk", "Whole milk")).toBe(true);
    expect(sameFood("rice", "rice cakes")).toBe(true);
    expect(sameFood("beef", "chicken")).toBe(false);
  });
  it("sameKey is strict: same words only", () => {
    expect(sameKey("Eggs", "egg")).toBe(true);
    expect(sameKey("rice", "white rice")).toBe(false);
  });
});

describe("sections and locations", () => {
  it("guesses the store section", () => {
    expect(sectionFor("Chicken breast")).toBe("meat");
    expect(sectionFor("Greek yogurt")).toBe("dairy");
    expect(sectionFor("Banana")).toBe("produce");
    expect(sectionFor("Peanut butter")).toBe("pantry");
    expect(sectionFor("Frozen peas")).toBe("frozen");
    expect(sectionFor("Mystery")).toBe("other");
  });
  it("puts it where it lives", () => {
    expect(locationFor("meat")).toBe("fridge");
    expect(locationFor("frozen")).toBe("freezer");
    expect(locationFor("pantry")).toBe("pantry");
  });
});

describe("use-by and order", () => {
  it("counts days", () => {
    expect(daysUntil("2027-01-02", today)).toBe(3);
    expect(daysUntil(null, today)).toBeNull();
  });
  it("flags 3 days or less, past dates too, never an Out item", () => {
    expect(isUseSoon({ use_by: "2027-01-02", status: "in_stock" }, today)).toBe(true);
    expect(isUseSoon({ use_by: "2027-01-03", status: "in_stock" }, today)).toBe(false);
    expect(isUseSoon({ use_by: "2026-12-28", status: "low" }, today)).toBe(true);
    expect(isUseSoon({ use_by: "2026-12-31", status: "out" }, today)).toBe(false);
  });
  it("lists use-soon first, soonest first", () => {
    const list = sortPantry([P("Apple"), P("Chicken", { use_by: "2027-01-01" }), P("Yogurt", { use_by: "2026-12-31" })], today);
    expect(list.map((i) => i.name)).toEqual(["Yogurt", "Chicken", "Apple"]);
  });
});

describe("withQty", () => {
  it("zero is Out, back up is In stock", () => {
    expect(withQty({ qty: 1, status: "low" }, 0)).toEqual({ qty: 0, status: "out" });
    expect(withQty({ qty: 0, status: "out" }, 2)).toEqual({ qty: 2, status: "in_stock" });
  });
  it("stepping down to 1 marks Low, up again clears it", () => {
    expect(withQty({ qty: 2, status: "in_stock" }, 1)).toEqual({ qty: 1, status: "low" });
    expect(withQty({ qty: 1, status: "low" }, 3)).toEqual({ qty: 3, status: "in_stock" });
  });
  it("leaves a manual Low alone when the count is unchanged in kind", () => {
    expect(withQty({ qty: 5, status: "low" }, 4)).toEqual({ qty: 4, status: "low" });
  });
});

describe("filters and restock", () => {
  const items = [P("Rice", { location: "pantry" }), P("Milk", { location: "fridge", status: "low", staple: true }), P("Peas", { location: "freezer", status: "out", staple: true })];
  it("filters by location, status and search", () => {
    expect(filterPantry(items, { loc: "fridge" }).map((i) => i.name)).toEqual(["Milk"]);
    expect(filterPantry(items, { status: "out" }).map((i) => i.name)).toEqual(["Peas"]);
    expect(filterPantry(items, { q: "ric" }).map((i) => i.name)).toEqual(["Rice"]);
  });
  it("suggests restocking Low/Out staples only", () => {
    expect(restockSuggestions(items).map((i) => i.name)).toEqual(["Milk", "Peas"]);
  });
});

describe("staple suggestions", () => {
  it("uses most-logged, favourites and shared recipe ingredients, minus what is pinned", () => {
    const out = stapleSuggestions({
      frequent: [{ item: mi("Banana"), count: 6 }, { item: mi("Cake"), count: 1 }, { item: mi("Eggs"), count: 4 }],
      favourites: [{ id: "f", kind: "favorite", name: "Fav", portions: 1, items: [mi("Oats")] }],
      recipes: [recipe("r1", "A", [mi("Rice"), mi("Chicken")]), recipe("r2", "B", [mi("rice"), mi("Beans")])],
      pantry: [P("Egg", { staple: true })],
    });
    const names = out.map((s) => s.name);
    expect(names).toContain("Banana");
    expect(names).toContain("Oats");
    expect(names).toContain("Rice");
    expect(names).not.toContain("Cake");
    expect(names).not.toContain("Eggs");
    expect(names).not.toContain("Chicken");
    expect(names[0]).toBe("Banana");
  });
});

describe("grocery list", () => {
  it("raises the quantity instead of duplicating", () => {
    const r = mergeGrocery([{ id: "g1", name: "Eggs", qty: 1 }], { name: "egg", qty: 2 });
    expect(r).toEqual({ action: "inc", id: "g1", qty: 3 });
    expect(mergeGrocery([{ id: "g1", name: "Eggs", qty: 1 }], { name: "Milk", qty: 1 })).toEqual({ action: "new" });
  });
  it("groups by store section, unchecked first", () => {
    const g = groupGrocery([
      { section: "dairy" as const, name: "Milk", checked: true },
      { section: "dairy" as const, name: "Butter", checked: false },
      { section: "produce" as const, name: "Apple", checked: false },
    ]);
    expect(g.map((x) => x.section)).toEqual(["produce", "dairy"]);
    expect(g[1].items.map((i) => i.name)).toEqual(["Butter", "Milk"]);
  });
});

describe("what can I make", () => {
  const rice = P("White rice (cooked)", { calories: 205, protein_g: 4, carbs_g: 45, fat_g: 0.4 });
  const chicken = P("Chicken breast (cooked)", { calories: 165, protein_g: 31, carbs_g: 0, fat_g: 3.6, use_by: "2026-12-31" });
  const bowl = recipe("r1", "Chicken bowl", [mi("Chicken breast", 300, 40), mi("Rice", 200, 4)]);
  const stirfry = recipe("r2", "Chicken stir fry", [mi("Chicken breast", 300, 40), mi("Rice", 200, 4), mi("Soy sauce", 10, 1), mi("Broccoli", 50, 4)]);
  const far = recipe("r3", "Lasagna", [mi("Pasta"), mi("Beef"), mi("Cheese"), mi("Tomato sauce")]);
  const left = { calories: 1200, protein: 90, carbs: null, fat: null };

  it("sorts saved recipes into Use soon / Make now / Missing 1-2 and drops the rest", () => {
    const g = whatCanIMake({ saved: [bowl, stirfry, far], pantry: [rice, chicken], today, left, hour: 12 });
    const names = (l: { name: string }[]) => l.map((x) => x.name);
    expect(names(g.useSoon)).toEqual(expect.arrayContaining(["Chicken bowl", "Chicken stir fry"]));
    expect(g.useSoon.find((o) => o.name === "Chicken stir fry")?.missing).toEqual(["Soy sauce", "Broccoli"]);
    expect(names([...g.makeNow, ...g.missing, ...g.useSoon])).not.toContain("Lasagna");
  });
  it("puts a makeable recipe with nothing expiring under Make now", () => {
    const g = whatCanIMake({ saved: [bowl], pantry: [P("Rice"), P("Chicken breast")], today, left, hour: 12 });
    const saved = g.makeNow.filter((o) => o.kind === "recipe");
    expect(saved.map((o) => o.name)).toEqual(["Chicken bowl"]);
    expect(saved[0].macros.calories).toBe(500);
  });
  it("an Out item does not count as on hand", () => {
    const g = whatCanIMake({ saved: [bowl], pantry: [P("Rice"), P("Chicken breast", { status: "out", qty: 0 })], today, left, hour: 12 });
    expect(g.makeNow.filter((o) => o.kind === "recipe")).toHaveLength(0);
    expect(g.missing.find((o) => o.kind === "recipe")?.missing).toEqual(["Chicken breast"]);
  });
  it("Low still counts as on hand", () => {
    const g = whatCanIMake({ saved: [bowl], pantry: [P("Rice", { status: "low" }), P("Chicken breast")], today, left, hour: 12 });
    expect(g.makeNow.filter((o) => o.kind === "recipe")).toHaveLength(1);
  });
  it("builds simple ideas from pantry food with estimated macros", () => {
    const g = whatCanIMake({ saved: [], pantry: [P("Eggs"), P("Cheddar cheese")], today, left, hour: 8 });
    const scramble = g.makeNow.find((o) => o.name === "Egg scramble");
    expect(scramble).toBeTruthy();
    expect(scramble!.estimated).toBe(true);
    expect(scramble!.macros.protein_g).toBeGreaterThan(15);
    expect(scramble!.uses.find((u) => u.label === "Eggs")?.servings).toBe(3);
  });
  it("an idea missing a required food shows exactly what is missing", () => {
    const g = whatCanIMake({ saved: [], pantry: [P("Rice")], today, left, hour: 18 });
    const o = g.missing.find((x) => x.name === "Chicken and rice bowl");
    expect(o?.missing).toEqual(["Chicken"]);
  });
});

describe("fit", () => {
  const opt = (cal: number, pro: number, meals: ("breakfast" | "lunch" | "dinner" | "snack")[] = []) => ({ macros: { calories: cal, protein_g: pro, carbs_g: 0, fat_g: 0 }, meals });
  it("prefers a meal sized for what is left, with protein", () => {
    const left = { calories: 1500, protein: 120, carbs: null, fat: null };
    expect(fitFor(opt(500, 40), left, 12).score).toBeGreaterThan(fitFor(opt(1400, 5), left, 12).score);
  });
  it("marks a meal that busts the day", () => {
    const f = fitFor(opt(800, 40), { calories: 500, protein: 40, carbs: null, fat: null }, 18);
    expect(f.text).toContain("300 over what's left");
  });
  it("nudges the right time of day", () => {
    const left = { calories: 1500, protein: 120, carbs: null, fat: null };
    expect(fitFor(opt(500, 40, ["breakfast"]), left, 8).score).toBeGreaterThan(fitFor(opt(500, 40, ["dinner"]), left, 8).score);
    expect(mealForHour(8)).toBe("breakfast");
    expect(mealForHour(13)).toBe("lunch");
    expect(mealForHour(19)).toBe("dinner");
    expect(mealForHour(22)).toBe("snack");
  });
});
