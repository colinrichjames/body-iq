import type { Food } from "@/lib/food";

/**
 * Built-in lists of everyday foods that rarely have a barcode (fresh produce, meat and fish, grains), per typical
 * serving using rounded USDA-style values. Local, so they work offline with no packaged-food noise. Real portions vary.
 */
export type CategoryKey = "produce" | "meat" | "grains";
export type Builtin = { name: string; group: string; serving: string; grams: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; sugar_g: number };
export type Produce = Builtin;

const p = (name: string, group: string, serving: string, grams: number, calories: number, protein_g: number, carbs_g: number, fat_g: number, fiber_g: number, sugar_g: number): Builtin => ({ name, group, serving, grams, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g });

/** From per-100 g values (cooked weight for meat, fish and grains), for a serving of `grams`. */
const r1 = (v: number) => Math.round(v * 10) / 10;
const q = (name: string, group: string, serving: string, grams: number, kcal100: number, p100: number, c100: number, f100: number, fiber100 = 0, sugar100 = 0): Builtin => {
  const k = grams / 100;
  return { name, group, serving, grams, calories: Math.round(kcal100 * k), protein_g: r1(p100 * k), carbs_g: r1(c100 * k), fat_g: r1(f100 * k), fiber_g: r1(fiber100 * k), sugar_g: r1(sugar100 * k) };
};

export const PRODUCE: Builtin[] = [
  p("Apple", "Fruit", "1 medium (182 g)", 182, 95, 0.5, 25, 0.3, 4.4, 19),
  p("Banana", "Fruit", "1 medium (118 g)", 118, 105, 1.3, 27, 0.4, 3.1, 14),
  p("Orange", "Fruit", "1 medium (131 g)", 131, 62, 1.2, 15, 0.2, 3.1, 12),
  p("Clementine", "Fruit", "1 fruit (74 g)", 74, 35, 0.6, 9, 0.1, 1.3, 7),
  p("Grapefruit", "Fruit", "1/2 medium (128 g)", 128, 52, 0.9, 13, 0.2, 2, 8.5),
  p("Lemon", "Fruit", "1 fruit (58 g)", 58, 17, 0.6, 5, 0.2, 1.6, 1.5),
  p("Lime", "Fruit", "1 fruit (67 g)", 67, 20, 0.5, 7, 0.1, 1.9, 1.1),
  p("Pear", "Fruit", "1 medium (178 g)", 178, 101, 0.6, 27, 0.2, 5.5, 17),
  p("Peach", "Fruit", "1 medium (150 g)", 150, 59, 1.4, 14, 0.4, 2.3, 13),
  p("Nectarine", "Fruit", "1 medium (142 g)", 142, 62, 1.5, 15, 0.5, 2.4, 11),
  p("Plum", "Fruit", "1 fruit (66 g)", 66, 30, 0.5, 7.5, 0.2, 0.9, 6.6),
  p("Apricot", "Fruit", "1 fruit (35 g)", 35, 17, 0.5, 4, 0.1, 0.7, 3.2),
  p("Cherries", "Fruit", "1 cup (138 g)", 138, 87, 1.5, 22, 0.3, 2.9, 18),
  p("Grapes", "Fruit", "1 cup (151 g)", 151, 104, 1.1, 27, 0.2, 1.4, 23),
  p("Strawberries", "Fruit", "1 cup (152 g)", 152, 49, 1, 12, 0.5, 3, 7.4),
  p("Blueberries", "Fruit", "1 cup (148 g)", 148, 84, 1.1, 21, 0.5, 3.6, 15),
  p("Raspberries", "Fruit", "1 cup (123 g)", 123, 64, 1.5, 15, 0.8, 8, 5.4),
  p("Blackberries", "Fruit", "1 cup (144 g)", 144, 62, 2, 14, 0.7, 7.6, 7),
  p("Watermelon", "Fruit", "1 cup diced (152 g)", 152, 46, 0.9, 11.5, 0.2, 0.6, 9.4),
  p("Cantaloupe", "Fruit", "1 cup diced (160 g)", 160, 54, 1.3, 13, 0.3, 1.4, 12.6),
  p("Honeydew melon", "Fruit", "1 cup diced (170 g)", 170, 61, 0.9, 15, 0.2, 1.4, 14),
  p("Pineapple", "Fruit", "1 cup chunks (165 g)", 165, 82, 0.9, 22, 0.2, 2.3, 16),
  p("Mango", "Fruit", "1 cup sliced (165 g)", 165, 99, 1.4, 25, 0.6, 2.6, 23),
  p("Kiwi", "Fruit", "1 medium (69 g)", 69, 42, 0.8, 10, 0.4, 2.1, 6.2),
  p("Papaya", "Fruit", "1 cup cubed (140 g)", 140, 55, 0.9, 14, 0.2, 2.5, 8.3),
  p("Pomegranate seeds", "Fruit", "1/2 cup (87 g)", 87, 72, 1.5, 16, 1, 3.5, 12),
  p("Avocado", "Fruit", "1/2 medium (100 g)", 100, 160, 2, 8.5, 14.7, 6.7, 0.7),
  p("Dates, Medjool", "Fruit", "1 date (24 g)", 24, 66, 0.4, 18, 0, 1.6, 16),
  p("Carrot", "Vegetables", "1 medium (61 g)", 61, 25, 0.6, 5.8, 0.1, 1.7, 2.9),
  p("Baby carrots", "Vegetables", "10 pieces (100 g)", 100, 35, 0.6, 8, 0.1, 2.9, 5),
  p("Celery", "Vegetables", "1 stalk (40 g)", 40, 6, 0.3, 1.2, 0.1, 0.6, 0.5),
  p("Cucumber", "Vegetables", "1 cup sliced (104 g)", 104, 16, 0.7, 3.8, 0.1, 0.5, 1.7),
  p("Tomato", "Vegetables", "1 medium (123 g)", 123, 22, 1.1, 4.8, 0.2, 1.5, 3.2),
  p("Cherry tomatoes", "Vegetables", "1 cup (149 g)", 149, 27, 1.3, 5.8, 0.3, 1.8, 3.9),
  p("Bell pepper, red", "Vegetables", "1 medium (119 g)", 119, 37, 1.2, 7.2, 0.4, 2.5, 5),
  p("Bell pepper, green", "Vegetables", "1 medium (119 g)", 119, 24, 1, 5.5, 0.2, 2, 3),
  p("Broccoli, raw", "Vegetables", "1 cup chopped (91 g)", 91, 31, 2.5, 6, 0.3, 2.4, 1.5),
  p("Cauliflower, raw", "Vegetables", "1 cup chopped (107 g)", 107, 27, 2.1, 5.3, 0.3, 2.1, 2),
  p("Spinach, raw", "Vegetables", "2 cups (60 g)", 60, 14, 1.7, 2.2, 0.2, 1.3, 0.3),
  p("Kale, raw", "Vegetables", "2 cups chopped (42 g)", 42, 21, 1.8, 4, 0.4, 1.7, 0.7),
  p("Romaine lettuce", "Vegetables", "2 cups shredded (94 g)", 94, 16, 1.2, 3.1, 0.3, 2, 1.2),
  p("Mixed salad greens", "Vegetables", "2 cups (85 g)", 85, 15, 1.4, 2.8, 0.2, 1.6, 1),
  p("Cabbage, green", "Vegetables", "1 cup shredded (70 g)", 70, 18, 1, 4.1, 0.1, 1.7, 2.4),
  p("Zucchini", "Vegetables", "1 medium (196 g)", 196, 33, 2.4, 6.1, 0.6, 2, 5),
  p("Mushrooms, white", "Vegetables", "1 cup sliced (70 g)", 70, 15, 2.2, 2.3, 0.2, 0.7, 1.4),
  p("Onion", "Vegetables", "1 medium (110 g)", 110, 44, 1.2, 10, 0.1, 1.9, 4.7),
  p("Garlic", "Vegetables", "3 cloves (9 g)", 9, 13, 0.6, 3, 0, 0.2, 0.1),
  p("Asparagus", "Vegetables", "6 spears (96 g)", 96, 19, 2.1, 3.7, 0.2, 1.9, 1.9),
  p("Green beans", "Vegetables", "1 cup (100 g)", 100, 31, 1.8, 7, 0.2, 2.7, 3.3),
  p("Sweet corn", "Vegetables", "1 ear (90 g)", 90, 77, 2.9, 17, 1.1, 2, 5.8),
  p("Peas, green", "Vegetables", "1/2 cup (80 g)", 80, 67, 4.3, 12, 0.2, 4.4, 4.7),
  p("Potato, russet", "Vegetables", "1 medium (173 g)", 173, 134, 3.7, 31, 0.2, 3.8, 1.3),
  p("Sweet potato", "Vegetables", "1 medium (130 g)", 130, 112, 2, 26, 0.1, 3.9, 5.4),
  p("Beet", "Vegetables", "1 medium (82 g)", 82, 35, 1.3, 8, 0.1, 2.3, 6),
  p("Radish", "Vegetables", "5 radishes (45 g)", 45, 7, 0.3, 1.5, 0, 0.7, 0.8),
  p("Eggplant", "Vegetables", "1 cup cubed (82 g)", 82, 20, 0.8, 4.8, 0.2, 2.5, 2.9),
  p("Butternut squash", "Vegetables", "1 cup cubed (140 g)", 140, 63, 1.4, 16, 0.1, 2.8, 3),
  p("Brussels sprouts", "Vegetables", "1 cup (88 g)", 88, 38, 3, 8, 0.3, 3.3, 1.9),
  p("Jalapeno", "Vegetables", "1 pepper (14 g)", 14, 4, 0.1, 0.8, 0.1, 0.4, 0.5),
];

export const MEAT: Builtin[] = [
  q("Chicken breast, cooked", "Chicken & turkey", "4 oz (113 g)", 113, 165, 31, 0, 3.6),
  q("Chicken thigh, cooked, no skin", "Chicken & turkey", "4 oz (113 g)", 113, 179, 24.8, 0, 8.2),
  q("Turkey breast, roasted", "Chicken & turkey", "4 oz (113 g)", 113, 135, 30, 0, 0.7),
  q("Ground turkey 93%, cooked", "Chicken & turkey", "4 oz (113 g)", 113, 213, 27, 0, 11),
  q("Ground beef 90% lean, cooked", "Beef & pork", "4 oz (113 g)", 113, 217, 26, 0, 11.7),
  q("Ground beef 85% lean, cooked", "Beef & pork", "4 oz (113 g)", 113, 250, 26, 0, 15),
  q("Sirloin steak, grilled", "Beef & pork", "4 oz (113 g)", 113, 200, 29, 0, 9),
  q("Ribeye steak, grilled", "Beef & pork", "4 oz (113 g)", 113, 291, 24, 0, 22),
  q("Pork tenderloin, roasted", "Beef & pork", "4 oz (113 g)", 113, 143, 26, 0, 3.5),
  q("Pork chop, cooked", "Beef & pork", "4 oz (113 g)", 113, 196, 27, 0, 9),
  q("Bacon, cooked", "Beef & pork", "2 slices (16 g)", 16, 541, 37, 1.4, 42),
  q("Ham, sliced", "Beef & pork", "3 slices (84 g)", 84, 145, 21, 1.5, 5.5),
  q("Salmon, baked", "Fish & seafood", "4 oz (113 g)", 113, 206, 22, 0, 12),
  q("Tuna steak, cooked", "Fish & seafood", "4 oz (113 g)", 113, 184, 30, 0, 6),
  q("Tuna, canned in water", "Fish & seafood", "1 can drained (113 g)", 113, 116, 26, 0, 0.8),
  q("Cod, baked", "Fish & seafood", "4 oz (113 g)", 113, 105, 23, 0, 0.9),
  q("Tilapia, baked", "Fish & seafood", "4 oz (113 g)", 113, 128, 26, 0, 2.7),
  q("Shrimp, cooked", "Fish & seafood", "4 oz (113 g)", 113, 99, 24, 0.2, 0.3),
];

export const GRAINS: Builtin[] = [
  q("White rice, cooked", "Rice & pasta", "1 cup (158 g)", 158, 130, 2.7, 28.2, 0.3, 0.4),
  q("Brown rice, cooked", "Rice & pasta", "1 cup (195 g)", 195, 112, 2.3, 23.5, 0.8, 1.8),
  q("Pasta, cooked", "Rice & pasta", "1 cup (140 g)", 140, 158, 5.8, 30.9, 0.9, 1.8),
  q("Whole wheat pasta, cooked", "Rice & pasta", "1 cup (140 g)", 140, 124, 5.3, 26.5, 0.5, 4.5),
  q("Couscous, cooked", "Rice & pasta", "1 cup (157 g)", 157, 112, 3.8, 23.2, 0.2, 1.4),
  // Dry (uncooked) amounts, for weighing or measuring before cooking. Values per 100 g dry.
  q("White rice, uncooked", "Rice & pasta", "1/4 cup dry (45 g)", 45, 365, 7.1, 80, 0.7, 1.3),
  q("Jasmine rice, uncooked", "Rice & pasta", "1/4 cup dry (45 g)", 45, 355, 7, 79, 0.6, 1),
  q("Basmati rice, uncooked", "Rice & pasta", "1/4 cup dry (45 g)", 45, 350, 8.5, 78, 0.8, 1),
  q("Brown rice, uncooked", "Rice & pasta", "1/4 cup dry (47 g)", 47, 370, 7.9, 77.2, 2.9, 3.5),
  q("Pasta, uncooked", "Rice & pasta", "2 oz dry (56 g)", 56, 371, 13, 74.7, 1.5, 3.2, 2.7),
  q("Whole wheat pasta, uncooked", "Rice & pasta", "2 oz dry (56 g)", 56, 352, 14.6, 73.4, 2.7, 8.5, 2.7),
  p("Banza chickpea pasta, uncooked", "Rice & pasta", "2 oz dry (56 g)", 56, 190, 11, 35, 3.5, 8, 5),
  q("Couscous, uncooked", "Rice & pasta", "1/4 cup dry (44 g)", 44, 376, 12.8, 77.4, 0.6, 5, 0),
  q("Quinoa, uncooked", "Other grains", "1/4 cup dry (43 g)", 43, 368, 14.1, 64.2, 6.1, 7, 0),
  q("Barley, pearled, uncooked", "Other grains", "1/4 cup dry (50 g)", 50, 352, 9.9, 77.7, 1.2, 15.6, 0.8),
  q("Steel-cut oats, uncooked", "Oats & cereal", "1/4 cup dry (40 g)", 40, 379, 13, 67.7, 6.5, 10, 1),
  q("Quinoa, cooked", "Other grains", "1 cup (185 g)", 185, 120, 4.4, 21.3, 1.9, 2.8),
  q("Barley, cooked", "Other grains", "1 cup (157 g)", 157, 123, 2.3, 28.2, 0.4, 3.8),
  q("Oatmeal, cooked", "Oats & cereal", "1 cup (234 g)", 234, 71, 2.5, 12, 1.5, 1.7),
  q("Rolled oats, dry", "Oats & cereal", "1/2 cup (40 g)", 40, 389, 16.9, 66.3, 6.9, 10.6),
  q("Corn flakes", "Oats & cereal", "1 cup (28 g)", 28, 357, 7.5, 84, 0.4, 3.3, 10),
  q("Granola", "Oats & cereal", "1/2 cup (61 g)", 61, 471, 10, 64, 20, 5.3, 25),
  q("Bread, white", "Bread & wraps", "1 slice (28 g)", 28, 265, 9, 49, 3.2, 2.7, 5),
  q("Bread, whole wheat", "Bread & wraps", "1 slice (28 g)", 28, 247, 13, 41, 3.4, 6.8, 6),
  q("Bagel, plain", "Bread & wraps", "1 medium (105 g)", 105, 257, 10, 50, 1.6, 2.3, 6),
  q("English muffin", "Bread & wraps", "1 muffin (57 g)", 57, 235, 8.2, 46, 1.6, 2.6, 5),
  q("Flour tortilla", "Bread & wraps", "1 medium (45 g)", 45, 311, 8.9, 53, 7.8, 3, 2),
  q("Corn tortilla", "Bread & wraps", "1 tortilla (26 g)", 26, 218, 5.7, 44.6, 2.9, 6.3, 1),
  q("Pita bread", "Bread & wraps", "1 pita (60 g)", 60, 275, 9.1, 55.7, 1.2, 2.2, 1.3),
  q("Naan", "Bread & wraps", "1 piece (90 g)", 90, 290, 9, 50, 6, 2, 3),
  q("Rice cake", "Other grains", "1 cake (9 g)", 9, 387, 8, 81.5, 2.8, 4, 0.5),
];

export const CATEGORIES: Record<CategoryKey, { label: string; items: Builtin[]; groups: string[]; none: string }> = {
  produce: { label: "Produce", items: PRODUCE, groups: ["Fruit", "Vegetables"], none: "fresh fruit or vegetables" },
  meat: { label: "Meat", items: MEAT, groups: ["Chicken & turkey", "Beef & pork", "Fish & seafood"], none: "meat or fish" },
  grains: { label: "Grains", items: GRAINS, groups: ["Rice & pasta", "Oats & cereal", "Bread & wraps", "Other grains"], none: "grains" },
};
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as CategoryKey[];

/** A built-in item as a Food, so it opens the usual details screen and adds with the + button. */
export function builtinFood(x: Builtin): Food {
  return { source: "builtin", barcode: null, name: x.name, brand: null, servingLabel: x.serving, grams: x.grams, calories: x.calories, protein_g: x.protein_g, carbs_g: x.carbs_g, fat_g: x.fat_g, sodium_mg: null, sugar_g: x.sugar_g, fiber_g: x.fiber_g };
}

/** Items in a category whose name contains every word typed, closest match first (name start, then a word start). Blank query: everything. */
export function findInCategory(cat: CategoryKey, query: string, limit = 60): Builtin[] {
  const items = CATEGORIES[cat].items;
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return items.slice(0, limit);
  const rank = (x: Builtin) => {
    const n = x.name.toLowerCase();
    return n.startsWith(words[0]) ? 0 : n.split(/[^a-z0-9]+/).some((w) => w.startsWith(words[0])) ? 1 : 2;
  };
  return items
    .filter((x) => words.every((w) => x.name.toLowerCase().includes(w)))
    .map((x, i) => ({ x, i, r: rank(x) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((e) => e.x)
    .slice(0, limit);
}


const PROCESSED = ["en:juices", "en:fruit-juices", "en:jams", "en:fruit-preserves", "en:snacks", "en:desserts", "en:beverages", "en:sweet-snacks", "en:dried-fruits", "en:canned-foods", "en:frozen-foods", "en:sauces", "en:soups", "en:meals", "en:fruit-based-beverages", "en:fruit-compotes", "en:chips-and-fries", "en:breads", "en:cakes", "en:biscuits-and-cakes", "en:biscuits", "en:pizzas", "en:sandwiches", "en:sausages", "en:burgers", "en:prepared-meals", "en:cookies"];
const TAGS: Record<CategoryKey, string[]> = {
  produce: ["en:fruits", "en:vegetables", "en:fresh-fruits", "en:fresh-vegetables", "en:berries", "en:citrus", "en:leaf-vegetables", "en:root-vegetables"],
  meat: ["en:fresh-meats", "en:meats", "en:poultry", "en:fishes", "en:seafood", "en:fresh-fishes", "en:chicken", "en:beef", "en:pork", "en:turkeys"],
  grains: ["en:cereals-and-their-products", "en:cereals", "en:rices", "en:pastas", "en:oat-flakes", "en:grains", "en:quinoa"],
};

/** Which built-in category an Open Food Facts product belongs to, from its category tags. Best effort: tags are patchy and processed foods are left out. */
export function categoryFromTags(tags: unknown): CategoryKey | undefined {
  if (!Array.isArray(tags)) return undefined;
  const t = tags.filter((x): x is string => typeof x === "string");
  if (t.some((x) => PROCESSED.includes(x))) return undefined;
  return CATEGORY_KEYS.find((k) => t.some((x) => TAGS[k].includes(x)));
}
