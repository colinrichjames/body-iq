import { addDays, isIsoDate } from "./dates";
import { parseDay } from "./coach-actions";

/**
 * Free-text parsing for the coach: meals ("add a meal to today: two eggs and oatmeal") and workouts ("add a workout:
 * squats 4×5 at 60 kg, then rows"). Pure functions. They only read what was typed; foods and last loads are looked up
 * afterwards from the user's own data, and every assumption is returned so it can be printed on the card.
 */

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type Meal = (typeof MEAL_SLOTS)[number];

const WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  half: 0.5,
  couple: 2,
};
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[×✕]/g, "x").replace(/\s+/g, " ").trim();

/** Meal slot from the local hour: breakfast to 10:30, lunch to 14:30, snack to 17:00, dinner to 21:30, else snack. */
export function inferMeal(hour: number): Meal {
  return hour < 10.5 ? "breakfast" : hour < 14.5 ? "lunch" : hour < 17 ? "snack" : hour < 21.5 ? "dinner" : "snack";
}

export type FoodPart = {
  raw: string;
  qty: number;
  unit: string | null;
  name: string;
};
export type MealRequest = { day: string; meal: Meal | null; parts: FoodPart[] };

const UNITS = "g|grams?|oz|ounces?|cups?|slices?|tbsp|tablespoons?|tsp|scoops?|bowls?|glass(?:es)?|servings?|pieces?";

function partOf(raw: string): FoodPart | null {
  let s = norm(raw)
    .replace(/^(some|the|my)\s+/, "")
    .trim();
  if (!s) return null;
  let qty = 1;
  let unit: string | null = null;
  const num = s.match(/^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*(?:x\s*)?/);
  const word = s.match(new RegExp(`^(${Object.keys(WORDS).join("|")})\\b\\s*(?:of\\s+)?`));
  if (num) {
    qty = num[1].includes("/") ? Number(num[1].split("/")[0]) / Number(num[1].split("/")[1]) : Number(num[1].replace(",", "."));
    s = s.slice(num[0].length);
  } else if (word) {
    qty = WORDS[word[1]];
    s = s.slice(word[0].length).replace(/^(an?)\s+/, "");
  }
  const u = s.match(new RegExp(`^(${UNITS})\\b\\s*(?:of\\s+)?`));
  if (u) {
    unit = u[1]
      .replace(/s$/, "")
      .replace(/^gram$/, "g")
      .replace(/^ounce$/, "oz")
      .replace(/^tablespoon$/, "tbsp")
      .replace(/^glasse$/, "glass");
    s = s.slice(u[0].length);
  }
  const name = s.replace(/\b(please|too|also)\b/g, "").trim();
  if (!name || !(qty > 0 && qty <= (unit === "g" || unit === "oz" ? 5000 : 100))) return null;
  return { raw: raw.trim(), qty, unit, name };
}

/** Splits "chicken bowl and a shake, 2 eggs" into parts. */
export function splitFoods(body: string): FoodPart[] {
  return body
    .split(/\s*(?:,|\+|&|;|\band\b|\bwith\b|\bplus\b)\s*/)
    .map(partOf)
    .filter((p): p is FoodPart => !!p);
}

const NOT_FOOD = /\b(workout|session|run|ride|swim|lift|scan|weigh|weight|water|target|goal|check-?in|plan|race|protein target|calorie target)\b/;

/**
 * "Add a meal to today: two eggs and oatmeal", "log my lunch: chicken bowl and a shake", "I had a banana for
 * breakfast", "add that to dinner". Null when the text isn't a request to log food (or gives calories, which the
 * plain calorie entry handles).
 */
export function parseMealRequest(raw: string, ctx: { today: string }): MealRequest | null {
  const t = norm(raw).replace(/[?!.]+$/g, "");
  if (!/^(add|log|put|record|enter|save|i (?:just )?(?:ate|had)|ate|had|eat)\b/.test(t)) return null;
  const lead = t.split(":")[0];
  if (NOT_FOOD.test(lead) && !/\b(meal|lunch|breakfast|dinner|snack|food)\b/.test(lead)) return null;
  if (/\b\d{2,4}\s*(?:cal|cals|calories|kcal)\b/.test(t)) return null;
  const meal = (MEAL_SLOTS.find((m) => new RegExp(`\\b${m}\\b`).test(t)) as Meal | undefined) ?? (/\bmorning\b/.test(t) ? "breakfast" : null);
  const day = /\byesterday\b/.test(t) ? addDays(ctx.today, -1) : (parseDay(t.replace(/\b(mon|tue|wed|thu|fri|sat|sun)\w*\b/g, ""), ctx.today) ?? ctx.today);

  let body: string;
  if (t.includes(":")) body = t.slice(t.indexOf(":") + 1);
  else {
    body = t
      .replace(/^(add|log|put|record|enter|save|i (?:just )?ate|i (?:just )?had|ate|had|eat)\s+/, "")
      .replace(/\b(?:to|for|in|into|as)\s+(?:my\s+)?(?:today'?s?\s+)?(?:breakfast|lunch|dinner|snack|food log|log|today|yesterday)\b/g, "")
      .replace(/\b(?:today|yesterday)\b/g, "")
      .replace(/\b(?:my|a)\s+(?:meal|food)\b/g, "");
  }
  body = body
    .replace(/\b(?:for|at|in|to)\s+(?:my\s+)?(?:breakfast|lunch|dinner|snack)\b/g, "")
    .replace(/\byesterday\b|\btoday\b/g, "")
    .trim();
  const parts = splitFoods(body);
  if (!parts.length) return null;
  return { day, meal, parts };
}

// ---- foods -------------------------------------------------------------------------------------------------

/** Everyday words mapped to the names in the food list. */
export const FOOD_ALIASES: Record<string, string> = {
  oatmeal: "rolled oats",
  oats: "rolled oats",
  porridge: "rolled oats",
  eggs: "egg",
  "scrambled eggs": "egg",
  "fried egg": "egg",
  chicken: "chicken breast",
  rice: "white rice",
  pasta: "pasta",
  yoghurt: "greek yogurt",
  yogurt: "greek yogurt",
  "protein shake": "whey protein shake",
  shake: "whey protein shake",
  "protein powder": "whey protein shake",
  milk: "whole milk",
  "peanut butter": "peanut butter",
  toast: "bread",
  bread: "bread",
  beef: "ground beef",
  steak: "ground beef",
  fish: "salmon",
  beans: "black beans",
  pizza: "pizza",
  potato: "potato",
  potatoes: "potato",
  avocado: "avocado",
  banana: "banana",
  bananas: "banana",
  apple: "apple",
  apples: "apple",
};

/** The typical dishes the food list doesn't have, as rough estimates. Always shown as estimates. */
const DISHES: {
  re: RegExp;
  label: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}[] = [
  {
    re: /\b(burrito|bowl)\b/,
    label: "bowl",
    calories: 650,
    protein_g: 40,
    carbs_g: 70,
    fat_g: 20,
  },
  {
    re: /\b(sandwich|wrap|sub)\b/,
    label: "sandwich",
    calories: 500,
    protein_g: 28,
    carbs_g: 50,
    fat_g: 18,
  },
  {
    re: /\b(burger|cheeseburger)\b/,
    label: "burger",
    calories: 600,
    protein_g: 30,
    carbs_g: 40,
    fat_g: 33,
  },
  {
    re: /\bsalad\b/,
    label: "salad",
    calories: 350,
    protein_g: 20,
    carbs_g: 20,
    fat_g: 20,
  },
  {
    re: /\b(smoothie)\b/,
    label: "smoothie",
    calories: 300,
    protein_g: 15,
    carbs_g: 50,
    fat_g: 4,
  },
  {
    re: /\b(stir[- ]?fry|curry)\b/,
    label: "plate",
    calories: 600,
    protein_g: 35,
    carbs_g: 65,
    fat_g: 20,
  },
  {
    re: /\b(soup|stew|chili)\b/,
    label: "bowl",
    calories: 300,
    protein_g: 18,
    carbs_g: 30,
    fat_g: 10,
  },
  {
    re: /\b(tacos?)\b/,
    label: "taco",
    calories: 200,
    protein_g: 10,
    carbs_g: 18,
    fat_g: 10,
  },
];

export function estimateDish(name: string): {
  name: string;
  amount_label: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
} | null {
  const hit = DISHES.find((d) => d.re.test(name));
  if (!hit) return null;
  const title = name.replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    name: `${title} (estimate)`,
    amount_label: `1 ${hit.label}, estimated`,
    calories: hit.calories,
    protein_g: hit.protein_g,
    carbs_g: hit.carbs_g,
    fat_g: hit.fat_g,
  };
}

/** How many servings a typed amount is, given the food's serving label ("100 g", "1 cup", "1 large"). */
export function servingsFor(part: Pick<FoodPart, "qty" | "unit">, serving: string): number {
  const s = serving.toLowerCase();
  const g = s.match(/(\d+(?:\.\d+)?)\s*g\b/);
  const lead = s.match(/^(\d+(?:\.\d+)?)(?:\/(\d+))?/);
  const per = lead ? Number(lead[1]) / (lead[2] ? Number(lead[2]) : 1) || 1 : 1;
  if (part.unit === "g" && g) return part.qty / Number(g[1]);
  if (part.unit === "oz" && g) return (part.qty * 28.35) / Number(g[1]);
  if (part.unit && /^(cup|slice|tbsp|scoop)$/.test(part.unit) && s.includes(part.unit)) return part.qty / per;
  return part.qty;
}

// ---- workouts ----------------------------------------------------------------------------------------------

export type WorkoutLift = {
  name: string;
  sets: number | null;
  reps: number | null;
  weightLb: number | null;
  weightText: string | null;
};
export type WorkoutRequest =
  | {
      kind: "lift";
      date: string;
      lifts: WorkoutLift[];
      assumptions: string[];
      done: boolean;
    }
  | {
      kind: "cardio";
      date: string;
      sport: "run" | "bike" | "swim";
      minutes: number | null;
      km: number | null;
      unit: "mi" | "km";
      assumptions: string[];
      done: boolean;
    };

const LB_PER_KG = 2.2046226218;
const round1 = (n: number) => Math.round(n * 10) / 10;

const LIFT_ALIASES: [RegExp, string][] = [
  [/^squats?$|^back squats?$/, "Back Squat"],
  [/^front squats?$/, "Front Squat"],
  [/^rows?$|^barbell rows?$|^bent[- ]over rows?$/, "Barbell Row"],
  [/^bench$|^bench press$/, "Bench Press"],
  [/^deadlifts?$/, "Deadlift"],
  [/^(?:overhead|shoulder|military) press$|^ohp$/, "Overhead Press"],
  [/^pull-?ups?$/, "Pull-Up"],
  [/^chin-?ups?$/, "Chin-Up"],
  [/^lunges?$/, "Lunge"],
  [/^curls?$|^bicep curls?$/, "Biceps Curl"],
  [/^rdls?$|^romanian deadlifts?$/, "Romanian Deadlift"],
  [/^hip thrusts?$/, "Hip Thrust"],
  [/^dips?$/, "Dip"],
];
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
export const liftName = (raw: string) => LIFT_ALIASES.find(([re]) => re.test(raw.trim()))?.[1] ?? titleCase(raw.trim().replace(/s$/, "")).slice(0, 80);

function parseLift(chunk: string): WorkoutLift | null {
  let s = norm(chunk)
    .replace(/^(and|then|plus|also)\s+/, "")
    .replace(/^(a|some|the)\s+/, "")
    .trim();
  if (!s) return null;
  let sets: number | null = null;
  let reps: number | null = null;
  const sr = s.match(/(\d{1,2})\s*(?:x|sets? (?:of|x)|sets?)\s*(\d{1,3})(?:\s*reps?)?/);
  if (sr) {
    sets = Number(sr[1]);
    reps = Number(sr[2]);
    s = s.replace(sr[0], " ");
  } else {
    const only = s.match(/(\d{1,2})\s*sets?\b/);
    if (only) {
      sets = Number(only[1]);
      s = s.replace(only[0], " ");
    }
    const r = s.match(/(\d{1,3})\s*reps?\b/);
    if (r) {
      reps = Number(r[1]);
      s = s.replace(r[0], " ");
    }
  }
  let weightLb: number | null = null;
  let weightText: string | null = null;
  const w = s.match(/(?:at|@|with|using)?\s*(\d{1,4}(?:[.,]\d)?)\s*(kg|kgs|kilos?|lbs?|pounds?)\b/);
  if (w) {
    const v = Number(w[1].replace(",", "."));
    const kg = /^k/.test(w[2]);
    weightLb = round1(kg ? v * LB_PER_KG : v);
    weightText = kg ? `${v} kg (${weightLb} lb)` : `${v} lb`;
    s = s.replace(w[0], " ");
  }
  const name = s
    .replace(/\b(at|@|with|using|of)\b/g, " ")
    .replace(/[^a-z0-9\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!name || name.length < 2) return null;
  return { name: liftName(name), sets, reps, weightLb, weightText };
}

/**
 * "Add a workout: squats 4×5 at 60 kg, then rows", "add a run", "add a 5k", "add a 30 min swim". Returns the request
 * with every assumption listed, an `ask` when nothing usable was given, or null when it isn't an add-workout request.
 */
export function parseWorkoutRequest(raw: string, ctx: { today: string }): WorkoutRequest | { ask: string } | null {
  const t = norm(raw).replace(/[?!.]+$/g, "");
  const m = t.match(/^(?:please )?(?:add|log|create|plan|schedule|record|put in|i (?:did|lifted|ran|rode|swam))\s+(?:me\s+)?(?:a |an |my |some )?(.*)$/);
  if (!m) return null;
  const rest = m[1];
  const past = /^(?:i (?:did|lifted|ran|rode|swam)|log|record)\b/.test(t) && !/^log (?:a|an) (?:workout|run|swim|ride|lift)/.test(t);
  const date = (isIsoDate(t) ? t : parseDay(t.split(":")[0], ctx.today)) ?? ctx.today;
  const head = rest.split(":")[0];
  const cardio = head.match(/\b(run|jog|ride|bike|cycle|cycling|swim)\b/);
  const strengthWord = /\b(workout|lift|lifting|strength|session|gym|weights)\b/.test(head) || /\b(squat|bench|deadlift|row|press|curl)\w*/.test(rest);
  const hasLifts = rest.includes(":") || /\d\s*x\s*\d|\bsets?\b/.test(rest);

  if (cardio && !(hasLifts && strengthWord)) {
    const sport = (/swim/.test(cardio[1]) ? "swim" : /ride|bike|cycl/.test(cardio[1]) ? "bike" : "run") as "run" | "bike" | "swim";
    const assumptions: string[] = [];
    const min = rest.match(/(\d{1,3})\s*(?:min|mins|minutes?)\b/);
    const hr = rest.match(/(\d(?:\.\d)?)\s*(?:h|hr|hrs|hours?)\b/);
    const km = rest.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(km|kilometers?|kilometres?|k\b|mi|miles?)\b/);
    const fiveK = /\b(5k|10k)\b/.exec(rest);
    let km2: number | null = null;
    let unit: "mi" | "km" = "mi";
    if (km) {
      const v = Number(km[1].replace(",", "."));
      const mi = /^mi/.test(km[2]);
      unit = mi ? "mi" : "km";
      km2 = round1(mi ? v * 1.609344 : v);
    } else if (fiveK) {
      km2 = fiveK[1] === "5k" ? 5 : 10;
      unit = "km";
    }
    let minutes = min ? Number(min[1]) : hr ? Math.round(Number(hr[1]) * 60) : null;
    if (minutes === null && km2 === null) {
      minutes = 30;
      assumptions.push(`No time or distance given, so I used 30 min. Change it before confirming.`);
    }
    return {
      kind: "cardio",
      date,
      sport,
      minutes,
      km: km2,
      unit,
      assumptions,
      done: past,
    };
  }

  if (!strengthWord && !hasLifts)
    return /\b(workout|session)\b/.test(rest)
      ? {
          ask: 'What\'s in it? For example: "add a workout: squats 4x5 at 60 kg, then rows" or "add a 30 min run".',
        }
      : null;
  const body = rest.includes(":") ? rest.slice(rest.indexOf(":") + 1) : rest.replace(/^(workout|lift|lifting|strength session|strength|session)\b\s*/, "");
  const chunks = body
    .split(/\s*(?:,|;|\bthen\b|\band then\b|\+|\band\b)\s*/)
    .map((c) => c.trim())
    .filter(Boolean);
  const lifts = chunks.map(parseLift).filter((l): l is WorkoutLift => !!l);
  if (!lifts.length)
    return {
      ask: 'Which lifts? For example: "add a workout: squats 4x5 at 60 kg, then rows".',
    };
  const assumptions: string[] = [];
  for (const l of lifts) {
    if (l.sets === null || l.reps === null) {
      assumptions.push(`${l.name}: no sets x reps given, so I used ${l.sets ?? 3} x ${l.reps ?? 8}.`);
      l.sets ??= 3;
      l.reps ??= 8;
    }
  }
  return { kind: "lift", date, lifts, assumptions, done: past };
}
