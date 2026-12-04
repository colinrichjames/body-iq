import { COMMON_FOODS } from "./common-foods";
import { builtinFood, CATEGORIES, CATEGORY_KEYS } from "./food-categories";
import type { Food } from "./food";

/**
 * "Similar foods": a forgiving match over the built-in lists (produce, meat, grains, everyday foods) so a search never
 * ends empty. It copes with typos, plurals, word order and partial words, and always returns the closest few.
 */

const STOP = new Set(["and", "with", "the", "of", "a", "in", "raw", "fresh", "cooked", "plain", "organic"]);

/** Lowercase words, a trailing plural dropped ("eggs" and "egg" match, "berries" and "berry" too). */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map((w) => (w.endsWith("ies") && w.length > 4 ? w.slice(0, -3) + "y" : w.endsWith("es") && w.length > 4 && /(ch|sh|x|s|o)es$/.test(w) ? w.slice(0, -2) : w.endsWith("s") && !w.endsWith("ss") && w.length > 3 ? w.slice(0, -1) : w));
}

/** Edit distance, capped: returns cap + 1 as soon as it can't be within `cap`. */
export function editDistance(a: string, b: string, cap = 3): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** 0..1: how well one typed word matches one name word. Prefix and typo-tolerant. */
function wordScore(typed: string, name: string): number {
  if (typed === name) return 1;
  if (name.startsWith(typed) && typed.length >= 3) return 0.85;
  if (typed.startsWith(name) && name.length >= 3) return 0.7;
  const cap = typed.length <= 4 ? 1 : typed.length <= 7 ? 2 : 3;
  const d = editDistance(typed, name, cap);
  if (d <= cap) return Math.max(0.3, 0.8 - d * 0.2);
  if (typed.length >= 4 && name.includes(typed)) return 0.5;
  return 0;
}

type Entry = { food: Food; words: string[] };
let index: Entry[] | null = null;
function build(): Entry[] {
  if (index) return index;
  const out: Entry[] = [];
  const seen = new Set<string>();
  for (const k of CATEGORY_KEYS) {
    for (const x of CATEGORIES[k].items) {
      const key = x.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ food: builtinFood(x), words: words(x.name) });
    }
  }
  for (const c of COMMON_FOODS) {
    const key = c.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ food: { source: "builtin", barcode: null, name: c.name, brand: null, servingLabel: c.serving, calories: c.calories, protein_g: c.protein_g, carbs_g: c.carbs_g, fat_g: c.fat_g, sodium_mg: null, sugar_g: null, fiber_g: null }, words: words(c.name) });
  }
  return (index = out);
}

/** Every word in the built-in lists. Used to spell-correct a query. */
export function vocabulary(): string[] {
  return [...new Set(build().flatMap((e) => e.words))];
}

/** The closest built-in foods to what was typed. Returns up to `limit` even when nothing is close, unless the query is blank. */
export function similarFoods(query: string, limit = 8): Food[] {
  const typed = words(query);
  if (!typed.length) return [];
  const scored = build().map((e, i) => {
    // Each typed word takes its best-matching name word; unmatched typed words count against it a little.
    const per = typed.map((t) => Math.max(0, ...e.words.map((w) => wordScore(t, w))));
    const total = per.reduce((a, b) => a + b, 0) / typed.length;
    const coverage = per.filter((s) => s > 0).length / typed.length;
    // Shorter names win ties: "Banana" over "Banana bread loaf".
    return { e, i, score: total * 0.8 + coverage * 0.2 - e.words.length * 0.01 };
  });
  return scored
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((s) => s.e.food);
}

/** A spelling-corrected version of the query, or null if nothing needed fixing. "chiken brest" becomes "chicken breast". */
export function correctSpelling(query: string): string | null {
  const vocab = vocabulary();
  const typed = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  let changed = false;
  const fixed = typed.map((t) => {
    const w = words(t)[0] ?? t;
    if (t.length < 4 || vocab.includes(w)) return t;
    let best: string | null = null;
    const cap = t.length <= 5 ? 1 : t.length <= 8 ? 2 : 3;
    let bestD = cap;
    for (const v of vocab) {
      if (v[0] !== w[0]) continue; // typos rarely change the first letter
      const d = editDistance(w, v, bestD);
      if (d < bestD || (d === bestD && best === null)) {
        best = v;
        bestD = d;
      }
    }
    if (best && bestD <= cap && best !== w) {
      changed = true;
      return best;
    }
    return t;
  });
  return changed ? fixed.join(" ") : null;
}

/** Looser searches to try, in order, when the exact words found nothing: spelling fixed, then each word on its own (longest first). */
export function relaxedQueries(query: string, max = 3): string[] {
  const out: string[] = [];
  const fixed = correctSpelling(query);
  if (fixed) out.push(fixed);
  const parts = (fixed ?? query).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  if (parts.length > 1) for (const p of [...parts].sort((a, b) => b.length - a.length)) out.push(p);
  return [...new Set(out)].filter((q) => q !== query.toLowerCase().trim()).slice(0, max);
}
