import { findCommon } from "./common-foods";
import { perPortion, sumItems, type MealItem, type SavedFood } from "./meals";

/** Pantry, staples, grocery list and "what can I make?". Pure helpers: the screens and server actions both use these. */

export const LOCATIONS = ["fridge", "pantry", "freezer"] as const;
export type Loc = (typeof LOCATIONS)[number];
export const LOC_LABEL: Record<Loc, string> = { fridge: "Fridge", pantry: "Pantry", freezer: "Freezer" };
export const STATUSES = ["in_stock", "low", "out"] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<Status, string> = { in_stock: "In stock", low: "Low", out: "Out" };
export const SECTIONS = ["produce", "meat", "dairy", "pantry", "frozen", "other"] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_LABEL: Record<Section, string> = { produce: "Produce", meat: "Meat/Seafood", dairy: "Dairy/Eggs", pantry: "Pantry", frozen: "Frozen", other: "Other" };

export const isLoc = (v: unknown): v is Loc => LOCATIONS.includes(v as Loc);
export const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);
export const isSection = (v: unknown): v is Section => SECTIONS.includes(v as Section);

export type Macros = { calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null };
export type PantryItem = Macros & {
  id: string;
  name: string;
  brand: string | null;
  location: Loc;
  qty: number;
  status: Status;
  use_by: string | null;
  staple: boolean;
  section: Section;
  serving_label: string | null;
  barcode: string | null;
};
export type GroceryItem = Macros & { id: string; name: string; qty: number; section: Section; location: Loc; checked: boolean; staple: boolean; serving_label: string | null };

// --- Names ------------------------------------------------------------------------------------------------------------

const STOP = new Set(["fresh", "large", "medium", "small", "cooked", "raw", "dry", "dried", "whole", "of", "the", "a", "an", "and", "organic", "plain", "nonfat", "lowfat", "low", "fat", "cup", "cups", "g", "oz", "slice", "slices", "tbsp", "tsp"]);

const singular = (w: string) => (w.length > 3 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && /(oes|ches|shes|sses)$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** The words that identify a food: lower case, no sizes or "cooked", plural folded to singular. "Eggs, large" and "egg" give the same words. */
export function nameTokens(name: string): string[] {
  const words = name.toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-z0-9]+/).filter(Boolean).map(singular).filter((w) => !STOP.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)];
}

/** Same food? Every word of the shorter name is in the longer one ("rice" matches "white rice (cooked)"). */
export function sameFood(a: string, b: string): boolean {
  const x = nameTokens(a);
  const y = nameTokens(b);
  if (!x.length || !y.length) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w) => long.includes(w));
}

/** Exact same food, for de-duplicating the list: same words, same count. */
export const sameKey = (a: string, b: string) => {
  const x = nameTokens(a).sort().join(" ");
  const y = nameTokens(b).sort().join(" ");
  return x === y && (x !== "" || a.trim().toLowerCase() === b.trim().toLowerCase());
};

const RULES: [Section, RegExp][] = [
  ["frozen", /\b(frozen|ice cream|popsicle)\b/],
  ["pantry", /\b(canned|can of|peanut butter|almond butter|nut butter|butter bean|shelf)\b/],
  ["meat", /\b(chicken|beef|pork|turkey|salmon|fish|shrimp|steak|sausage|bacon|ham|lamb|cod|tilapia|tuna|jerky)\b/],
  ["dairy", /\b(milk|yogurt|yoghurt|cheese|egg|butter|cream|kefir|cottage|whey)\b/],
  ["produce", /\b(apple|banana|orange|berry|berries|blueberr|strawberr|raspberr|avocado|broccoli|spinach|lettuce|salad|tomato|onion|pepper|carrot|potato|lemon|lime|cucumber|kale|mushroom|garlic|fruit|vegetable|grape|melon|celery|zucchini|cauliflower|asparagus|pear|peach|mango)\b/],
  ["pantry", /\b(rice|pasta|oat|bread|bagel|tortilla|bean|lentil|flour|sugar|oil|honey|cereal|sauce|nut|almond|protein powder|noodle|cracker|granola|bar|coffee|tea|spice|salt|vinegar|syrup)\b/],
];
export function sectionFor(name: string): Section {
  const n = name.toLowerCase();
  for (const [s, re] of RULES) if (re.test(n)) return s;
  return "other";
}
export const locationFor = (s: Section): Loc => (s === "frozen" ? "freezer" : s === "pantry" || s === "other" ? "pantry" : "fridge");

// --- Dates, quantities, order ---------------------------------------------------------------------------------------

const DAY = 86_400_000;
export function daysUntil(day: string | null, today: string): number | null {
  if (!day) return null;
  const d = Date.parse(`${day}T00:00:00Z`);
  const t = Date.parse(`${today}T00:00:00Z`);
  return Number.isFinite(d) && Number.isFinite(t) ? Math.round((d - t) / DAY) : null;
}
/** Use-by within 3 days (or already past) and still in the house. */
export const isUseSoon = (i: Pick<PantryItem, "use_by" | "status">, today: string) => {
  const d = daysUntil(i.use_by, today);
  return d !== null && d <= 3 && i.status !== "out";
};

export function useByText(day: string | null, today: string): string | null {
  const d = daysUntil(day, today);
  if (d === null) return null;
  if (d < 0) return `Past use-by ${-d} day${d === -1 ? "" : "s"} ago`;
  if (d === 0) return "Use today";
  if (d === 1) return "Use by tomorrow";
  return `Use in ${d} days`;
}

/** Use-soon first (soonest first), then by name. */
export function sortPantry<T extends PantryItem>(items: T[], today: string): T[] {
  return [...items].sort((a, b) => {
    const sa = isUseSoon(a, today);
    const sb = isUseSoon(b, today);
    if (sa !== sb) return sa ? -1 : 1;
    if (sa && sb) return (daysUntil(a.use_by, today) ?? 0) - (daysUntil(b.use_by, today) ?? 0);
    return a.name.localeCompare(b.name);
  });
}

/** New quantity and status. Zero is Out; coming back from Out is In stock; stepping down to 1 or less marks Low. */
export function withQty(item: Pick<PantryItem, "qty" | "status">, qty: number): { qty: number; status: Status } {
  const q = Math.min(9999, Math.max(0, Math.round(qty * 100) / 100));
  if (q === 0) return { qty: 0, status: "out" };
  if (item.status === "out") return { qty: q, status: "in_stock" };
  if (q < item.qty && q <= 1 && item.status === "in_stock") return { qty: q, status: "low" };
  if (q > item.qty && q > 1 && item.status === "low") return { qty: q, status: "in_stock" };
  return { qty: q, status: item.status };
}

export const have = (i: Pick<PantryItem, "status">) => i.status !== "out";

export function filterPantry(items: PantryItem[], f: { loc?: Loc | null; status?: Status | null; q?: string }): PantryItem[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return items.filter((i) => (!f.loc || i.location === f.loc) && (!f.status || i.status === f.status) && (!q || `${i.name} ${i.brand ?? ""}`.toLowerCase().includes(q)));
}

/** Pinned staples that are Low or Out. */
export const restockSuggestions = (items: PantryItem[]) => items.filter((i) => i.staple && i.status !== "in_stock");

// --- Staples -------------------------------------------------------------------------------------------------------------

export type StapleSuggestion = { name: string; why: string; item: MealItem | null };

/** Foods to pin as staples: most-logged, favourites, and ingredients that turn up in several recipes. Skips what is already pinned. */
export function stapleSuggestions(opts: { frequent: { item: MealItem; count: number }[]; favourites: SavedFood[]; recipes: SavedFood[]; pantry: PantryItem[]; limit?: number }): StapleSuggestion[] {
  const pinned = opts.pantry.filter((p) => p.staple).map((p) => p.name);
  const out: (StapleSuggestion & { score: number })[] = [];
  const add = (name: string, why: string, item: MealItem | null, score: number) => {
    if (pinned.some((p) => sameKey(p, name))) return;
    const hit = out.find((o) => sameKey(o.name, name));
    if (hit) {
      hit.score += score;
      if (!hit.item && item) hit.item = item;
      return;
    }
    out.push({ name, why, item, score });
  };
  for (const f of opts.frequent) if (f.count >= 2) add(f.item.name, `Logged ${f.count} times`, f.item, f.count * 2);
  for (const s of opts.favourites) for (const i of s.items.slice(0, 1)) add(i.name, "Favourite", i, 3);
  const seen = new Map<string, { name: string; n: number; item: MealItem }>();
  for (const r of opts.recipes) for (const i of r.items) {
    const k = nameTokens(i.name).sort().join(" ");
    const cur = seen.get(k);
    if (cur) cur.n++;
    else seen.set(k, { name: i.name, n: 1, item: i });
  }
  for (const v of seen.values()) if (v.n >= 2) add(v.name, `In ${v.n} recipes`, v.item, v.n);
  return out.sort((a, b) => b.score - a.score).slice(0, opts.limit ?? 10).map((o) => ({ name: o.name, why: o.why, item: o.item }));
}

// --- Grocery list -------------------------------------------------------------------------------------------------------

/** Adding something already on the list raises its quantity instead of making a second row. */
export function mergeGrocery(existing: Pick<GroceryItem, "id" | "name" | "qty">[], add: { name: string; qty: number }): { action: "inc"; id: string; qty: number } | { action: "new" } {
  const hit = existing.find((e) => sameKey(e.name, add.name));
  return hit ? { action: "inc", id: hit.id, qty: Math.round((hit.qty + add.qty) * 100) / 100 } : { action: "new" };
}

export function groupGrocery<T extends { section: Section; name: string; checked: boolean }>(items: T[]): { section: Section; items: T[] }[] {
  return SECTIONS.map((s) => ({ section: s, items: items.filter((i) => i.section === s).sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name)) })).filter((g) => g.items.length);
}

// --- What can I make? -------------------------------------------------------------------------------------------------------

/** Ingredients nobody shops for. */
const FREE = new Set(["water", "salt", "pepper", "ice"]);

export type Ingredient = { label: string; any: string[]; servings: number; optional?: boolean };
export type MakeIdea = { id: string; name: string; meals: Meal[]; ingredients: Ingredient[] };
export type Meal = "breakfast" | "lunch" | "dinner" | "snack";

export const IDEAS: MakeIdea[] = [
  { id: "egg-scramble", name: "Egg scramble", meals: ["breakfast", "lunch"], ingredients: [{ label: "Eggs", any: ["egg"], servings: 3 }, { label: "Cheese", any: ["cheese"], servings: 0.5, optional: true }] },
  { id: "oats-banana", name: "Oatmeal with banana", meals: ["breakfast"], ingredients: [{ label: "Rolled oats", any: ["oat"], servings: 1 }, { label: "Banana", any: ["banana"], servings: 1 }, { label: "Milk", any: ["milk"], servings: 0.5, optional: true }] },
  { id: "yogurt-bowl", name: "Greek yogurt bowl", meals: ["breakfast", "snack"], ingredients: [{ label: "Greek yogurt", any: ["yogurt"], servings: 1 }, { label: "Fruit", any: ["banana", "blueberry", "berry", "apple", "strawberry"], servings: 1 }, { label: "Honey", any: ["honey"], servings: 0.5, optional: true }] },
  { id: "chicken-rice", name: "Chicken and rice bowl", meals: ["lunch", "dinner"], ingredients: [{ label: "Chicken", any: ["chicken"], servings: 1.5 }, { label: "Rice", any: ["rice"], servings: 1 }, { label: "Broccoli", any: ["broccoli"], servings: 1, optional: true }] },
  { id: "salmon-rice", name: "Salmon, rice and broccoli", meals: ["dinner"], ingredients: [{ label: "Salmon", any: ["salmon"], servings: 1.5 }, { label: "Rice", any: ["rice"], servings: 1 }, { label: "Broccoli", any: ["broccoli"], servings: 1 }] },
  { id: "tuna-toast", name: "Tuna on toast", meals: ["lunch", "snack"], ingredients: [{ label: "Tuna", any: ["tuna"], servings: 1 }, { label: "Bread", any: ["bread", "bagel"], servings: 2 }] },
  { id: "pb-toast", name: "Peanut butter toast", meals: ["breakfast", "snack"], ingredients: [{ label: "Bread", any: ["bread", "bagel"], servings: 2 }, { label: "Peanut butter", any: ["peanut butter"], servings: 1 }, { label: "Banana", any: ["banana"], servings: 1, optional: true }] },
  { id: "beef-pasta", name: "Beef pasta", meals: ["dinner"], ingredients: [{ label: "Ground beef", any: ["beef"], servings: 1 }, { label: "Pasta", any: ["pasta"], servings: 1.5 }] },
  { id: "burrito-bowl", name: "Bean and rice bowl", meals: ["lunch", "dinner"], ingredients: [{ label: "Black beans", any: ["bean"], servings: 1 }, { label: "Rice", any: ["rice"], servings: 1 }, { label: "Chicken or beef", any: ["chicken", "beef"], servings: 1, optional: true }] },
  { id: "shake", name: "Protein shake with banana", meals: ["breakfast", "snack"], ingredients: [{ label: "Protein powder", any: ["whey", "protein"], servings: 1 }, { label: "Milk", any: ["milk"], servings: 1 }, { label: "Banana", any: ["banana"], servings: 1, optional: true }] },
  { id: "cottage-fruit", name: "Cottage cheese and fruit", meals: ["snack", "breakfast"], ingredients: [{ label: "Cottage cheese", any: ["cottage"], servings: 1 }, { label: "Fruit", any: ["banana", "blueberry", "berry", "apple", "orange"], servings: 1 }] },
  { id: "egg-hash", name: "Egg and potato hash", meals: ["breakfast", "lunch"], ingredients: [{ label: "Eggs", any: ["egg"], servings: 2 }, { label: "Potato", any: ["potato"], servings: 1 }] },
  { id: "tofu-rice", name: "Tofu stir-fry bowl", meals: ["dinner"], ingredients: [{ label: "Tofu", any: ["tofu"], servings: 1.5 }, { label: "Rice", any: ["rice"], servings: 1 }, { label: "Broccoli", any: ["broccoli"], servings: 1, optional: true }] },
  { id: "avo-egg-toast", name: "Avocado and egg toast", meals: ["breakfast", "lunch"], ingredients: [{ label: "Bread", any: ["bread", "bagel"], servings: 2 }, { label: "Avocado", any: ["avocado"], servings: 1 }, { label: "Egg", any: ["egg"], servings: 1 }] },
];

export type MakeOption = {
  /** "idea:<id>" or "saved:<id>". */
  key: string;
  kind: "idea" | "recipe" | "meal";
  name: string;
  meals: Meal[];
  /** Estimated per serving. */
  macros: { calories: number; protein_g: number; carbs_g: number; fat_g: number };
  estimated: boolean;
  /** Ingredients you have, with the pantry row and how much one serving uses. */
  uses: { label: string; pantryId: string; servings: number }[];
  missing: string[];
  /** Items for saving an idea as a meal. */
  items: MealItem[];
  /** Uses a food that is near its use-by date. */
  useSoon: string[];
  fit?: Fit;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Per-serving macros of a pantry item: its own, else a common-food guess by name. */
export function itemMacros(p: Pick<PantryItem, "name" | "calories" | "protein_g" | "carbs_g" | "fat_g">): { m: { calories: number; protein_g: number; carbs_g: number; fat_g: number }; guessed: boolean; none: boolean } {
  if (p.calories !== null) return { m: { calories: p.calories, protein_g: p.protein_g ?? 0, carbs_g: p.carbs_g ?? 0, fat_g: p.fat_g ?? 0 }, guessed: false, none: false };
  const c = findCommon(p.name, 1)[0] ?? findCommon(nameTokens(p.name).join(" "), 1)[0];
  if (c) return { m: { calories: c.calories, protein_g: c.protein_g, carbs_g: c.carbs_g, fat_g: c.fat_g }, guessed: true, none: false };
  return { m: { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }, guessed: true, none: true };
}

const findHave = (pantry: PantryItem[], names: string[]) => pantry.find((p) => have(p) && names.some((n) => sameFood(n, p.name)));

function ideaOption(idea: MakeIdea, pantry: PantryItem[], today: string): MakeOption {
  const uses: MakeOption["uses"] = [];
  const missing: string[] = [];
  const items: MealItem[] = [];
  for (const ing of idea.ingredients) {
    const p = findHave(pantry, ing.any);
    if (!p) {
      if (!ing.optional) missing.push(ing.label);
      continue;
    }
    uses.push({ label: p.name, pantryId: p.id, servings: ing.servings });
    const { m } = itemMacros(p);
    items.push({ name: p.name, brand: p.brand, amount_label: `${ing.servings} × ${p.serving_label ?? "serving"}`, calories: r1(m.calories * ing.servings), protein_g: r1(m.protein_g * ing.servings), carbs_g: r1(m.carbs_g * ing.servings), fat_g: r1(m.fat_g * ing.servings), sodium_mg: null, sugar_g: null, fiber_g: null });
  }
  const t = sumItems(items);
  return { key: `idea:${idea.id}`, kind: "idea", name: idea.name, meals: idea.meals, macros: { calories: Math.round(t.calories), protein_g: Math.round(t.protein_g), carbs_g: Math.round(t.carbs_g), fat_g: Math.round(t.fat_g) }, estimated: true, uses, missing, items, useSoon: uses.filter((u) => isUseSoon(pantry.find((p) => p.id === u.pantryId)!, today)).map((u) => u.label) };
}

function savedOption(s: SavedFood, pantry: PantryItem[], today: string): MakeOption | null {
  if (s.kind === "favorite" || !s.items.length) return null;
  const uses: MakeOption["uses"] = [];
  const missing: string[] = [];
  for (const i of s.items) {
    if (FREE.has(i.name.trim().toLowerCase())) continue;
    const p = findHave(pantry, [i.name]);
    if (p) uses.push({ label: p.name, pantryId: p.id, servings: 1 });
    else missing.push(i.name);
  }
  const one = s.kind === "recipe" ? perPortion(s.items, s.portions) : sumItems(s.items);
  const m = { calories: Math.round(one.calories), protein_g: Math.round(one.protein_g), carbs_g: Math.round(one.carbs_g), fat_g: Math.round(one.fat_g) };
  return { key: `saved:${s.id}`, kind: s.kind as "recipe" | "meal", name: s.name, meals: [], macros: m, estimated: false, uses, missing, items: s.items, useSoon: uses.filter((u) => isUseSoon(pantry.find((p) => p.id === u.pantryId)!, today)).map((u) => u.label) };
}

export type Remaining = { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };
export type Fit = { score: number; text: string };

export const mealForHour = (hour: number): Meal => (hour < 10 ? "breakfast" : hour < 15 ? "lunch" : hour < 21 ? "dinner" : "snack");
const mealsLeft = (hour: number) => (hour < 11 ? 3 : hour < 16 ? 2 : 1);

/** How well one serving fits what is left of today: calories and protein against this meal's share, plus a nudge for the right meal time. */
export function fitFor(o: Pick<MakeOption, "macros" | "meals">, left: Remaining, hour: number): Fit {
  const cal = o.macros.calories;
  const share = left.calories !== null && left.calories > 0 ? left.calories / mealsLeft(hour) : null;
  let score = 70;
  let text = `${cal} cal, ${o.macros.protein_g} g protein`;
  if (left.calories !== null) {
    if (left.calories <= 0) {
      score -= 40;
      text += ". You're at your calories for today";
    } else if (cal > left.calories) {
      score -= 45;
      text += `. ${(cal - left.calories).toLocaleString("en-US")} over what's left`;
    } else if (share) {
      score -= Math.min(35, (Math.abs(cal - share) / share) * 35);
      text += `. Fits: ${Math.round(left.calories).toLocaleString("en-US")} cal left`;
    }
  }
  if (left.protein !== null && left.protein > 0) {
    const want = left.protein / mealsLeft(hour);
    score -= Math.min(20, (Math.max(0, want - o.macros.protein_g) / want) * 20);
  } else score += Math.min(10, o.macros.protein_g / 5);
  if (o.meals.length) score += o.meals.includes(mealForHour(hour)) ? 10 : -10;
  return { score: Math.round(score), text };
}

export type MakeGroups = { useSoon: MakeOption[]; makeNow: MakeOption[]; missing: MakeOption[] };

/**
 * Everything you could cook, in three groups, each option once: Use soon (uses food near its use-by date and is missing 0-2),
 * Make now (nothing missing), Missing 1-2. Best fit first within each group. Anything missing 3 or more is left out.
 */
export function whatCanIMake(opts: { saved: SavedFood[]; pantry: PantryItem[]; today: string; left: Remaining; hour: number }): MakeGroups {
  const all: MakeOption[] = [];
  for (const s of opts.saved) {
    const o = savedOption(s, opts.pantry, opts.today);
    if (o) all.push(o);
  }
  for (const i of IDEAS) all.push(ideaOption(i, opts.pantry, opts.today));
  const good = all.filter((o) => o.uses.length > 0 && o.missing.length <= 2 && (o.kind !== "idea" || o.macros.calories > 0)).map((o) => ({ ...o, fit: fitFor(o, opts.left, opts.hour) }));
  const best = (a: MakeOption, b: MakeOption) => (b.fit?.score ?? 0) - (a.fit?.score ?? 0) || a.name.localeCompare(b.name);
  const useSoon = good.filter((o) => o.useSoon.length).sort(best);
  const rest = good.filter((o) => !o.useSoon.length);
  return { useSoon, makeNow: rest.filter((o) => !o.missing.length).sort(best), missing: rest.filter((o) => o.missing.length).sort(best) };
}

/** One option by its key ("idea:<id>" or "saved:<id>"), whether or not it is makeable. */
export function optionFor(key: string, saved: SavedFood[], pantry: PantryItem[], today: string): MakeOption | null {
  if (key.startsWith("idea:")) {
    const idea = IDEAS.find((i) => i.id === key.slice(5));
    return idea ? ideaOption(idea, pantry, today) : null;
  }
  const s = saved.find((x) => x.id === key.slice(6));
  return key.startsWith("saved:") && s ? savedOption(s, pantry, today) : null;
}
