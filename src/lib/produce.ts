import type { Food } from "@/lib/food";

/**
 * Everyday fresh fruit and vegetables, per typical serving (rounded USDA-style values). Local, so it works offline and
 * with no packaged-food noise. Values are typical; real fruit varies in size.
 */
export type Produce = { name: string; group: "Fruit" | "Vegetables"; serving: string; grams: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; sugar_g: number };

const p = (name: string, group: Produce["group"], serving: string, grams: number, calories: number, protein_g: number, carbs_g: number, fat_g: number, fiber_g: number, sugar_g: number): Produce => ({ name, group, serving, grams, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g });

export const PRODUCE: Produce[] = [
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

export const PRODUCE_GROUPS = ["Fruit", "Vegetables"] as const;

/** A produce item as a Food, so it opens the usual details screen and adds with the + button. */
export function produceFood(x: Produce): Food {
  return { source: "produce", barcode: null, name: x.name, brand: null, servingLabel: x.serving, grams: x.grams, calories: x.calories, protein_g: x.protein_g, carbs_g: x.carbs_g, fat_g: x.fat_g, sodium_mg: null, sugar_g: x.sugar_g, fiber_g: x.fiber_g };
}

/** Produce whose name contains every word typed, closest match first (name start, then a word start). Blank query: everything. */
export function findProduce(query: string, limit = 60): Produce[] {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return PRODUCE.slice(0, limit);
  const rank = (x: Produce) => {
    const n = x.name.toLowerCase();
    return n.startsWith(words[0]) ? 0 : n.split(/[^a-z0-9]+/).some((w) => w.startsWith(words[0])) ? 1 : 2;
  };
  return PRODUCE.filter((x) => words.every((w) => x.name.toLowerCase().includes(w)))
    .map((x, i) => ({ x, i, r: rank(x) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((e) => e.x)
    .slice(0, limit);
}

/** Open Food Facts category tags that mark fresh produce. Best effort: tags are patchy and processed foods are left out. */
export function looksLikeProduce(tags: unknown): boolean {
  if (!Array.isArray(tags)) return false;
  const t = tags.filter((x): x is string => typeof x === "string");
  const fresh = t.some((x) => ["en:fruits", "en:vegetables", "en:fresh-fruits", "en:fresh-vegetables", "en:berries", "en:citrus", "en:leaf-vegetables", "en:root-vegetables"].includes(x));
  if (!fresh) return false;
  const processed = ["en:juices", "en:fruit-juices", "en:jams", "en:fruit-preserves", "en:snacks", "en:desserts", "en:beverages", "en:sweet-snacks", "en:dried-fruits", "en:canned-foods", "en:frozen-foods", "en:sauces", "en:soups", "en:meals", "en:fruit-based-beverages", "en:fruit-compotes", "en:chips-and-fries", "en:breads", "en:cakes", "en:biscuits-and-cakes"];
  return !t.some((x) => processed.includes(x));
}
