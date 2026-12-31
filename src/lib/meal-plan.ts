import { have, isUseSoon, optionFor, sameFood, useByText as byText, type Meal, type PantryItem } from "./pantry";
import type { SavedFood } from "./meals";
import { dowName, type WorkDay } from "./day-plan";

/** The week's meals against the pantry: what is covered, what is short, what to cook ahead, what to buy. */

export const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];
export type PlannedMeal = { id: string; day: string; meal: Meal; key: string; name: string; servings: number; prep: boolean };
export type Extra = { pantryId: string; name: string; servings: number };
export type Need = { pantryId: string; name: string; need: number; have: number; short: number };
export type Coverage = { needs: Need[]; missing: { name: string; meals: string[] }[]; gone: PlannedMeal[]; covered: number; total: number; pct: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Adds up what the planned meals (and optional extra foods, such as fuel around sessions) take from the pantry. */
export function weekCoverage(opts: { meals: PlannedMeal[]; saved: SavedFood[]; pantry: PantryItem[]; today: string; extras?: Extra[] }): Coverage {
  const need = new Map<string, number>();
  const missing = new Map<string, { name: string; meals: Set<string> }>();
  const gone: PlannedMeal[] = [];
  for (const m of opts.meals) {
    const o = optionFor(m.key, opts.saved, opts.pantry, opts.today);
    if (!o) {
      gone.push(m);
      continue;
    }
    for (const u of o.uses) need.set(u.pantryId, (need.get(u.pantryId) ?? 0) + u.servings * m.servings);
    for (const name of o.missing) {
      const hit = [...missing.values()].find((x) => sameFood(x.name, name));
      if (hit) hit.meals.add(m.name);
      else missing.set(name.toLowerCase(), { name, meals: new Set([m.name]) });
    }
  }
  for (const e of opts.extras ?? []) need.set(e.pantryId, (need.get(e.pantryId) ?? 0) + e.servings);

  const needs: Need[] = [...need.entries()].flatMap(([id, n]) => {
    const p = opts.pantry.find((x) => x.id === id);
    if (!p) return [];
    const haveQty = have(p) ? p.qty : 0;
    return [{ pantryId: id, name: p.name, need: r2(n), have: haveQty, short: Math.max(0, r2(n - haveQty)) }];
  });
  const miss = [...missing.values()].map((x) => ({ name: x.name, meals: [...x.meals] }));
  const total = needs.length + miss.length;
  const covered = needs.filter((n) => n.short === 0).length;
  return { needs: needs.sort((a, b) => b.short - a.short || a.name.localeCompare(b.name)), missing: miss, gone, covered, total, pct: total === 0 ? 100 : Math.round((covered / total) * 100) };
}

/** What to buy: each short pantry food (rounded up) and each ingredient the pantry lacks. */
export function groceryFromCoverage(c: Coverage): { name: string; qty: number }[] {
  return [...c.needs.filter((n) => n.short > 0).map((n) => ({ name: n.name, qty: Math.ceil(n.short) })), ...c.missing.map((m) => ({ name: m.name, qty: 1 }))];
}

export type PlanFlag = { text: string; fix: "grocery" | null };

/** Things to look at, in plain words. The fix is always one tap and never silent. */
export function planFlags(opts: { days: string[]; meals: PlannedMeal[]; coverage: Coverage; pantry: PantryItem[]; today: string; training: Record<string, number> }): PlanFlag[] {
  const out: PlanFlag[] = [];
  for (const d of opts.days) {
    if (d < opts.today) continue;
    if ((opts.training[d] ?? 0) >= 60 && !opts.meals.some((m) => m.day === d && m.meal === "dinner")) out.push({ text: `${dowName(d)} has ${Math.round(opts.training[d] / 60 * 10) / 10} h of training and no dinner planned.`, fix: null });
  }
  for (const n of opts.coverage.needs.filter((x) => x.short > 0)) out.push({ text: `${n.name}: the week needs ${n.need}, you have ${n.have}.`, fix: "grocery" });
  for (const m of opts.coverage.missing) out.push({ text: `${m.name} is not in your pantry (for ${m.meals.slice(0, 2).join(", ")}).`, fix: "grocery" });
  for (const g of opts.coverage.gone) out.push({ text: `${g.name} on ${dowName(g.day)} is no longer a saved meal.`, fix: null });
  const used = new Set(opts.coverage.needs.map((n) => n.pantryId));
  for (const p of opts.pantry.filter((x) => have(x) && isUseSoon(x, opts.today) && !used.has(x.id)).slice(0, 3)) out.push({ text: `${p.name} ${byText(p.use_by, opts.today)?.toLowerCase() ?? "is close to its use-by date"} and no meal uses it.`, fix: null });
  return out;
}

// --- Prep ---------------------------------------------------------------------------------------------------------------

export type PrepItem = { key: string; name: string; servings: number; lines: string[] };

/** The batch-cooking checklist: each prepped meal once, with total servings and what goes in. */
export function prepList(opts: { meals: PlannedMeal[]; saved: SavedFood[]; pantry: PantryItem[]; today: string }): PrepItem[] {
  const by = new Map<string, PrepItem>();
  for (const m of opts.meals.filter((x) => x.prep)) {
    const hit = by.get(m.key);
    if (hit) {
      hit.servings = r2(hit.servings + m.servings);
      continue;
    }
    by.set(m.key, { key: m.key, name: m.name, servings: m.servings, lines: [] });
  }
  for (const it of by.values()) {
    const o = optionFor(it.key, opts.saved, opts.pantry, opts.today);
    if (!o) continue;
    it.lines = [...o.uses.map((u) => `${r2(u.servings * it.servings)} × ${u.label}`), ...o.missing.map((m) => `${m} (not in pantry)`)];
  }
  return [...by.values()];
}

/** The best day to cook ahead: a WFH or Off day with the least training, Sunday winning ties. */
export function suggestPrepDay(opts: { days: string[]; work: Record<string, WorkDay | null>; training: Record<string, number>; today: string }): string | null {
  const ok = opts.days.filter((d) => d >= opts.today && ["wfh", "off"].includes(opts.work[d]?.mode ?? ""));
  if (!ok.length) return null;
  return ok.slice().sort((a, b) => (opts.training[a] ?? 0) - (opts.training[b] ?? 0) || (dowName(b) === "Sunday" ? 1 : 0) - (dowName(a) === "Sunday" ? 1 : 0) || (a < b ? -1 : 1))[0];
}

/** Copies one week's meals to the next. Returns rows for the new week; meals already planned there are never touched. */
export function copyWeek(meals: PlannedMeal[], addDays: (d: string, n: number) => string, existingNext: PlannedMeal[]): Omit<PlannedMeal, "id">[] {
  if (existingNext.length) return [];
  return meals.map((m) => ({ day: addDays(m.day, 7), meal: m.meal, key: m.key, name: m.name, servings: m.servings, prep: m.prep }));
}
