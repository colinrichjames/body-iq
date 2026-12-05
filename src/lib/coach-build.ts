import type { CardField } from "./coach-chat";
import { FOOD_ALIASES, estimateDish, inferMeal, servingsFor, MEAL_SLOTS, type FoodPart, type Meal, type MealRequest, type WorkoutRequest } from "./coach-nl";
import { findCommon } from "./common-foods";
import { formatDay } from "./dates";
import type { Food } from "./food";
import type { MealItem } from "./meals";

/**
 * Turns a parsed natural-language request into a proposal: the params saved with the card, the lines shown on it,
 * and the fields the user can change before confirming. Pure functions; the server action supplies the food sources
 * and the history. Nutrition always comes from the app's own food data (saved foods, recent entries, the built-in
 * list, Open Food Facts), and a dish that matches none of them is a labelled estimate. Nothing is ever invented for
 * a food the data has.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;
export type FoodSources = { saved: Food[]; recent: Food[]; off: Food[] };
export type Resolved = {
  base: MealItem;
  servings: number;
  source: "saved" | "recent" | "builtin" | "database" | "estimate";
};

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
const hits = (foods: Food[], query: string) => {
  const w = words(query);
  return w.length ? foods.filter((f) => w.every((x) => f.name.toLowerCase().includes(x))) : [];
};
const toItem = (f: Food): MealItem => ({
  name: f.name,
  brand: f.brand,
  amount_label: f.servingLabel,
  calories: f.calories,
  protein_g: f.protein_g,
  carbs_g: f.carbs_g,
  fat_g: f.fat_g,
  sodium_mg: f.sodium_mg,
  sugar_g: f.sugar_g,
  fiber_g: f.fiber_g,
});

/** The search term for a spoken food: the alias if there is one ("oatmeal" is "rolled oats"). */
export const searchTerm = (name: string) => FOOD_ALIASES[name.toLowerCase()] ?? name.toLowerCase();

/** Order: your saved foods, your recent entries, the built-in list, Open Food Facts, then a labelled dish estimate. */
export function resolvePart(part: FoodPart, src: FoodSources): Resolved | null {
  const q = searchTerm(part.name);
  const tiers: [Resolved["source"], Food[]][] = [
    ["saved", hits(src.saved, part.name).concat(hits(src.saved, q))],
    ["recent", hits(src.recent, part.name).concat(hits(src.recent, q))],
    [
      "builtin",
      findCommon(q, 3).map((c) => ({
        source: "builtin" as const,
        barcode: null,
        name: c.name,
        brand: null,
        servingLabel: c.serving,
        calories: c.calories,
        protein_g: c.protein_g,
        carbs_g: c.carbs_g,
        fat_g: c.fat_g,
        sodium_mg: null,
        sugar_g: null,
        fiber_g: null,
      })),
    ],
  ];
  const pick = (source: Resolved["source"], f: Food): Resolved => ({
    base: toItem(f),
    servings: Math.max(0.05, Math.round(servingsFor(part, f.servingLabel) * 100) / 100 || 1),
    source,
  });
  for (const [source, foods] of tiers) if (foods[0]) return pick(source, foods[0]);
  // A dish ("chicken bowl") has no real entry anywhere, so a labelled estimate beats a random packaged product.
  const est = estimateDish(part.name);
  if (est)
    return {
      base: {
        ...est,
        brand: null,
        sodium_mg: null,
        sugar_g: null,
        fiber_g: null,
      },
      servings: part.qty,
      source: "estimate",
    };
  if (src.off[0]) return pick("database", src.off[0]);
  return null;
}

export const scaleItem = (base: MealItem, servings: number): MealItem => {
  const s = (v: number | null) => (v === null ? null : r1(v * servings));
  return {
    ...base,
    amount_label: servings === 1 ? base.amount_label : `${r1(servings)} x ${base.amount_label ?? "serving"}`,
    calories: r1(base.calories * servings),
    protein_g: r1(base.protein_g * servings),
    carbs_g: r1(base.carbs_g * servings),
    fat_g: r1(base.fat_g * servings),
    sodium_mg: s(base.sodium_mg),
    sugar_g: s(base.sugar_g),
    fiber_g: s(base.fiber_g),
  };
};

export type Proposal = {
  kind: "log_food" | "add_workout";
  params: Record<string, unknown>;
  title: string;
  lines: string[];
  fields: CardField[];
};
export type Built = { proposal: Proposal } | { ask: string };

const sumOf = (items: MealItem[]) => ({
  cal: Math.round(items.reduce((a, i) => a + i.calories, 0)),
  p: r1(items.reduce((a, i) => a + i.protein_g, 0)),
  c: r1(items.reduce((a, i) => a + i.carbs_g, 0)),
  f: r1(items.reduce((a, i) => a + i.fat_g, 0)),
});
const SOURCE_NOTE: Record<Resolved["source"], string> = {
  saved: "your saved foods",
  recent: "your food log",
  builtin: "the app's food list",
  database: "Open Food Facts",
  estimate: "an estimate",
};

/** "two eggs and oatmeal" with resolved foods becomes a meal card. One question at most, only for a food nothing knows. */
export function buildMeal(req: MealRequest, resolved: (Resolved | null)[], hour: number, today: string): Built {
  const missing = req.parts.filter((_, i) => !resolved[i]);
  if (missing.length)
    return {
      ask: `I couldn't find "${missing[0].name}" in the food data. Tell me its calories and protein (for example "${missing[0].name}, 300 cal, 20 g protein") or a similar food, and I'll log the rest too.`,
    };
  const rs = resolved as Resolved[];
  const meal: Meal = req.meal ?? inferMeal(hour);
  const items = rs.map((r) => scaleItem(r.base, r.servings));
  const t = sumOf(items);
  const lines = [
    ...items.map((i, k) => `${i.name}${i.amount_label ? ` (${i.amount_label})` : ""}: ${Math.round(i.calories)} cal, ${i.protein_g} g protein, ${i.carbs_g} g carbs, ${i.fat_g} g fat. Source: ${SOURCE_NOTE[rs[k].source]}.`),
    `Total: ${t.cal} cal, ${t.p} g protein, ${t.c} g carbs, ${t.f} g fat.`,
    `${formatDay(req.day, { weekday: true })}, ${meal}${req.meal ? "" : " (guessed from the time of day; change it below)"}.`,
    ...rs.flatMap((r, k) => (r.source === "estimate" ? [`${items[k].name} is a rough estimate, not a measured food. Edit the portion if you know it.`] : [])),
  ];
  return {
    proposal: {
      kind: "log_food",
      params: {
        day: req.day,
        meal,
        items,
        base: rs.map((r) => r.base),
        servings: rs.map((r) => r.servings),
      },
      title: `Log to ${meal}: ${items.map((i) => i.name.replace(/\s*\(.*$/, "")).join(", ")}`,
      lines,
      fields: [
        {
          key: "meal",
          label: "Meal",
          kind: "select",
          value: meal,
          options: [...MEAL_SLOTS],
        },
        ...rs.map((r, k): CardField => ({
          key: `servings_${k}`,
          label: `${items[k].name.replace(/\s*\(.*$/, "")}, servings`,
          kind: "number",
          value: r.servings,
          min: 0.25,
          max: 20,
          step: 0.25,
        })),
      ],
    },
  };
  void today;
}

// ---- workouts -------------------------------------------------------------------------------------------------

export type LiftHistory = {
  name: string;
  weightLb: number | null;
  sets: number | null;
  reps: number | null;
};

/** Matches a typed lift to a name already in the log ("Back Squat" to "Back Squat (barbell)"), so history lines up. */
export function matchHistoryName(name: string, history: LiftHistory[]): LiftHistory | null {
  const n = name.toLowerCase();
  return history.find((h) => h.name.toLowerCase() === n) ?? history.find((h) => h.name.toLowerCase().includes(n) || n.includes(h.name.toLowerCase())) ?? null;
}

export function buildWorkout(
  req: WorkoutRequest,
  history: LiftHistory[],
  sportTitles: { run: string; bike: string; swim: string } = {
    run: "Run",
    bike: "Bike ride",
    swim: "Swim",
  },
): Built {
  if (req.kind === "cardio") {
    const title = sportTitles[req.sport];
    const bits = [req.km ? (req.unit === "km" ? `${r1(req.km)} km` : `${r1(req.km / 1.609344)} mi`) : null, req.minutes ? `${req.minutes} min` : null].filter(Boolean).join(", ");
    return {
      proposal: {
        kind: "add_workout",
        params: {
          type: "cardio",
          date: req.date,
          sport: req.sport,
          title,
          minutes: req.minutes,
          km: req.km,
          unit: req.unit,
          done: req.done,
        },
        title: `Add ${title.toLowerCase()} on ${formatDay(req.date, { weekday: true })}`,
        lines: [`${title}: ${bits}.`, `${formatDay(req.date, { weekday: true })}. ${req.done ? "Recorded as done." : "Added as planned."}`, ...req.assumptions],
        fields: [
          {
            key: "minutes",
            label: "Minutes",
            kind: "number",
            value: req.minutes ?? 0,
            min: 0,
            max: 600,
            step: 5,
          },
          {
            key: "done",
            label: "Already done",
            kind: "toggle",
            value: req.done,
          },
        ],
      },
    };
  }
  const assumptions = [...req.assumptions];
  const lifts = req.lifts.map((l) => {
    const h = matchHistoryName(l.name, history);
    let weight = l.weightLb;
    if (weight === null) {
      if (h?.weightLb) {
        weight = h.weightLb;
        assumptions.push(`${l.name}: no load given, so I used your last session's ${h.weightLb} lb.`);
      } else assumptions.push(`${l.name}: no load given and none in your log, so it has no weight. Set one below.`);
    }
    return {
      name: h?.name ?? l.name,
      sets: l.sets ?? 3,
      reps: l.reps ?? 8,
      weight_lb: weight,
    };
  });
  const lines = [
    ...lifts.map((l) => `${l.name}: ${l.sets} x ${l.reps}${l.weight_lb ? ` at ${l.weight_lb} lb` : ", no load"}.`),
    `${formatDay(req.date, { weekday: true })}. ${req.done ? "Recorded as done." : "Added as planned; mark it done after you train."}`,
    ...assumptions,
  ];
  return {
    proposal: {
      kind: "add_workout",
      params: {
        type: "lift",
        date: req.date,
        title: "Strength session",
        lifts,
        done: req.done,
      },
      title: `Add strength session on ${formatDay(req.date, { weekday: true })}`,
      lines,
      fields: [
        ...lifts.flatMap((l, k): CardField[] => [
          {
            key: `sets_${k}`,
            label: `${l.name}, sets`,
            kind: "number",
            value: l.sets,
            min: 1,
            max: 20,
            step: 1,
          },
          {
            key: `reps_${k}`,
            label: `${l.name}, reps`,
            kind: "number",
            value: l.reps,
            min: 1,
            max: 100,
            step: 1,
          },
          {
            key: `weight_${k}`,
            label: `${l.name}, lb`,
            kind: "number",
            value: l.weight_lb ?? 0,
            min: 0,
            max: 1500,
            step: 2.5,
          },
        ]),
        { key: "done", label: "Already done", kind: "toggle", value: req.done },
      ],
    },
  };
}

// ---- card edits -----------------------------------------------------------------------------------------------

export type EditValues = Record<string, string | number | boolean>;
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

/**
 * Applies what the user changed on a card to the saved proposal, validating every value. Anything outside the
 * fields the card offered is ignored. Returns the new params, or an error and nothing changed.
 */
export function applyEdits(kind: string, params: Record<string, unknown>, values: EditValues): { params: Record<string, unknown> } | { error: string } {
  if (kind === "log_food") {
    const base = (params.base as MealItem[] | undefined) ?? [];
    const old = (params.servings as number[] | undefined) ?? [];
    if (!base.length || old.length !== base.length) return { params };
    const meal = values.meal === undefined ? String(params.meal) : String(values.meal);
    if (!(MEAL_SLOTS as readonly string[]).includes(meal)) return { error: "Pick breakfast, lunch, dinner or snack." };
    const servings = base.map((_, k) => (values[`servings_${k}`] === undefined ? old[k] : num(values[`servings_${k}`])));
    if (servings.some((s) => !(s >= 0.05 && s <= 50))) return { error: "A portion must be between 0.05 and 50 servings." };
    return {
      params: {
        ...params,
        meal,
        servings,
        items: base.map((b, k) => scaleItem(b, servings[k])),
      },
    };
  }
  if (kind === "add_workout") {
    const out: Record<string, unknown> = { ...params };
    if (values.done !== undefined) out.done = values.done === true || values.done === "true";
    if (params.type === "cardio") {
      if (values.minutes !== undefined) {
        const m = num(values.minutes);
        if (!(m > 0 && m <= 600)) return { error: "Minutes must be between 1 and 600." };
        out.minutes = Math.round(m);
      }
      return { params: out };
    }
    const lifts = (
      (params.lifts as {
        name: string;
        sets: number;
        reps: number;
        weight_lb: number | null;
      }[]) ?? []
    ).map((l, k) => {
      const sets = values[`sets_${k}`] === undefined ? l.sets : num(values[`sets_${k}`]);
      const reps = values[`reps_${k}`] === undefined ? l.reps : num(values[`reps_${k}`]);
      const w = values[`weight_${k}`] === undefined ? l.weight_lb : num(values[`weight_${k}`]);
      return { name: l.name, sets, reps, weight_lb: w === 0 ? null : w };
    });
    for (const l of lifts) {
      if (!(Number.isInteger(l.sets) && l.sets >= 1 && l.sets <= 20))
        return {
          error: `${l.name}: sets must be a whole number from 1 to 20.`,
        };
      if (!(Number.isInteger(l.reps) && l.reps >= 1 && l.reps <= 100))
        return {
          error: `${l.name}: reps must be a whole number from 1 to 100.`,
        };
      if (l.weight_lb !== null && !(l.weight_lb > 0 && l.weight_lb <= 1500)) return { error: `${l.name}: that weight isn't valid.` };
    }
    out.lifts = lifts;
    return { params: out };
  }
  return { params };
}
