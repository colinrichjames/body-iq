import { addDays, diffDays } from "./dates";
import { classify } from "./intensity";

/**
 * Dynamic daily fuel targets: carbs by day type, protein by whether fat loss is the goal, fat as the remainder with a
 * floor, and any deficit taken only from Rest and Light days. A body-fat floor and a no-cuts-in-Build/Peak rule are
 * hard limits: nothing in here will aim below the floor weight or propose a cut when the plan is in those phases.
 */

export type Goalpost = { date: string; lb: number };

export type FuelSetup = {
  weightLb: number;
  bodyFatPct: number;
  /** Never target below this body-fat percentage. */
  floorPct: number;
  /** Where each phase should be: 7-day average weight on that date. Interpolated between points. */
  goalposts: Goalpost[];
  /** Calories removed from Rest and Light days only, 0-300, set by an accepted weekly check-in. */
  cutKcal: number;
  proteinLoseG: number;
  proteinHoldG: [number, number];
  fatFloorG: number;
  /** On-bike carbs per hour at the start and end of the season, and the dates between which it progresses. */
  bike: { from: string; to: string; startG: number; endG: number };
  /** Fat-loss phases from the plan: weeks in these phases use the higher protein target. */
  loseUntil: string;
  /** When daily creatine started. It holds 1-2 lb of water in muscle, which the check-in must not read as fat gain. */
  creatineStart: string | null;
};

export type DayType = "rest" | "light" | "standard" | "quality" | "long";
export const DAY_LABEL: Record<DayType, string> = { rest: "Rest", light: "Light", standard: "Standard", quality: "Quality", long: "Long" };
/** Carbs in g/kg of body weight by day type. */
export const CARB_PER_KG: Record<DayType, [number, number]> = { rest: [4, 5], light: [4, 5], standard: [6, 7], quality: [7, 8], long: [8, 10] };

export const leanLb = (s: Pick<FuelSetup, "weightLb" | "bodyFatPct">) => Math.round(s.weightLb * (1 - s.bodyFatPct / 100) * 10) / 10;
/** The lowest weight the plan will aim at: lean mass at the floor body-fat percentage. */
export const floorLb = (s: Pick<FuelSetup, "weightLb" | "bodyFatPct" | "floorPct">) => Math.ceil((leanLb(s) / (1 - s.floorPct / 100)) * 10) / 10;

export const COLIN_FUEL: FuelSetup = {
  weightLb: 180,
  bodyFatPct: 15,
  floorPct: 10,
  goalposts: [
    { date: "2027-01-04", lb: 180 },
    { date: "2027-02-28", lb: 176 },
    { date: "2027-04-25", lb: 173.5 },
    { date: "2027-06-06", lb: 173 },
    { date: "2027-09-12", lb: 171.5 },
  ],
  cutKcal: 0,
  proteinLoseG: 200,
  proteinHoldG: [160, 180],
  fatFloorG: 75,
  bike: { from: "2027-01-04", to: "2027-08-22", startG: 60, endG: 90 },
  loseUntil: "2027-04-25",
  creatineStart: null,
};

const num = (v: unknown, lo: number, hi: number, fb: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb;
};
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Reads stored fuel settings. Returns null when none were saved. The floor can't be set below 10%. */
export function sanitizeFuel(input: unknown): FuelSetup | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const d = COLIN_FUEL;
  if (o.weightLb === undefined) return null;
  const gp = Array.isArray(o.goalposts) ? o.goalposts.filter((g): g is Goalpost => !!g && isDate((g as Goalpost).date) && Number.isFinite(Number((g as Goalpost).lb))).map((g) => ({ date: g.date, lb: Number(g.lb) })) : d.goalposts;
  const bike = (o.bike ?? {}) as Record<string, unknown>;
  const ph = Array.isArray(o.proteinHoldG) ? o.proteinHoldG : d.proteinHoldG;
  const s: FuelSetup = {
    weightLb: num(o.weightLb, 80, 500, d.weightLb),
    bodyFatPct: num(o.bodyFatPct, 3, 60, d.bodyFatPct),
    floorPct: num(o.floorPct, 10, 40, d.floorPct),
    goalposts: gp.sort((a, b) => (a.date < b.date ? -1 : 1)),
    cutKcal: Math.round(num(o.cutKcal, 0, 300, 0) / 25) * 25,
    proteinLoseG: Math.round(num(o.proteinLoseG, 80, 350, d.proteinLoseG)),
    proteinHoldG: [Math.round(num(ph[0], 80, 350, 160)), Math.round(num(ph[1], 80, 350, 180))],
    fatFloorG: Math.round(num(o.fatFloorG, 40, 150, d.fatFloorG)),
    bike: { from: isDate(bike.from) ? bike.from : d.bike.from, to: isDate(bike.to) ? bike.to : d.bike.to, startG: Math.round(num(bike.startG, 20, 120, d.bike.startG)), endG: Math.round(num(bike.endG, 20, 120, d.bike.endG)) },
    loseUntil: isDate(o.loseUntil) ? o.loseUntil : d.loseUntil,
    creatineStart: isDate(o.creatineStart) ? o.creatineStart : null,
  };
  // Goalposts below the floor are lifted to it.
  const fl = floorLb(s);
  s.goalposts = s.goalposts.map((g) => ({ ...g, lb: Math.max(g.lb, fl) }));
  return s;
}

// --- Day type --------------------------------------------------------------------------------------------------------

export type DaySession = { sport: string; title: string; planned_duration_min?: number | null; actual_duration_min?: number | null; status?: string };
const mins = (w: DaySession) => w.actual_duration_min ?? w.planned_duration_min ?? 0;
const ENDURANCE = new Set(["bike", "run", "swim", "hyrox", "brick"]);

/** Rest, Light, Standard, Quality or Long from what the day holds. */
export function dayType(sessions: DaySession[]): DayType {
  const live = sessions.filter((w) => w.status !== "skipped" && w.sport !== "mobility");
  if (!live.length) return "rest";
  const cls = live.map((w) => ({ w, c: classify({ sport: w.sport as never, title: w.title, planned_duration_min: w.planned_duration_min }) }));
  if (cls.some(({ w, c }) => (c.long && ENDURANCE.has(w.sport)) || c.race || ((w.sport === "bike" || w.sport === "run") && mins(w) >= (w.sport === "bike" ? 120 : 90)))) return "long";
  if (cls.some(({ w, c }) => c.level === "hard" && ENDURANCE.has(w.sport))) return "quality";
  const endurance = live.filter((w) => ENDURANCE.has(w.sport)).reduce((n, w) => n + mins(w), 0);
  const total = live.reduce((n, w) => n + mins(w), 0);
  if (endurance === 0 && total <= 60) return "light";
  if (endurance <= 30 && total <= 45) return "light";
  return "standard";
}

// --- Targets ---------------------------------------------------------------------------------------------------------

export type FuelTargets = { type: DayType; calories: number; protein: number; carbs: number; fat: number; carbsPerKg: number; note: string };

/** Rough energy burn per minute by sport and effort, for the fat remainder only. */
function burnPerMin(w: DaySession): number {
  const c = classify({ sport: w.sport as never, title: w.title, planned_duration_min: w.planned_duration_min });
  const hard = c.level === "hard";
  if (w.sport === "bike") return hard ? 11 : 9;
  if (w.sport === "run") return hard ? 13 : 11;
  if (w.sport === "swim") return 8;
  if (w.sport === "strength") return 5;
  return 7;
}

const kgOf = (lb: number) => lb / 2.2046;

/** The phase's weight goal on a date: interpolated between goalposts, held before the first and after the last. */
export function goalLbOn(s: FuelSetup, date: string): number {
  const g = s.goalposts;
  if (!g.length) return s.weightLb;
  if (date <= g[0].date) return g[0].lb;
  for (let i = 1; i < g.length; i++) {
    if (date <= g[i].date) {
      const span = diffDays(g[i - 1].date, g[i].date) || 1;
      return Math.round((g[i - 1].lb + ((g[i].lb - g[i - 1].lb) * diffDays(g[i - 1].date, date)) / span) * 10) / 10;
    }
  }
  return g[g.length - 1].lb;
}

/** Targets for one day. A deficit (cutKcal) comes off Rest and Light days only, carbs first; the fat floor and protein hold. */
export function fuelTargets(s: FuelSetup, date: string, sessions: DaySession[]): FuelTargets {
  const type = dayType(sessions);
  const kg = kgOf(s.weightLb);
  const losing = date <= s.loseUntil;
  const protein = losing ? s.proteinLoseG : Math.round((s.proteinHoldG[0] + s.proteinHoldG[1]) / 2);
  const [lo, hi] = CARB_PER_KG[type];
  const perKg = (lo + hi) / 2;
  let carbs = Math.round(perKg * kg);
  let note = "";
  if ((type === "rest" || type === "light") && s.cutKcal > 0) {
    // Carbs first. Never below 3 g/kg.
    const cut = Math.min(Math.round(s.cutKcal / 4), Math.max(0, carbs - Math.round(3 * kg)));
    carbs -= cut;
    note = `${cut * 4} kcal below baseline from carbs, taken on this lighter day only.`;
  } else if (type === "long" || type === "quality") note = "Fully fuelled, no deficit on hard days.";
  const burn = Math.round(1869 * 1.3 * (s.weightLb / 180) + sessions.filter((w) => w.status !== "skipped").reduce((n, w) => n + mins(w) * burnPerMin(w), 0));
  const fatCap = Math.round(1.5 * kg);
  const fat = Math.min(fatCap, Math.max(s.fatFloorG, Math.round((burn - protein * 4 - carbs * 4) / 9)));
  return { type, calories: protein * 4 + carbs * 4 + fat * 9, protein, carbs, fat, carbsPerKg: Math.round((carbs / kg) * 10) / 10, note };
}

/** On-bike carbs per hour on a date: from the start figure to the end figure across the season, in steps of 5. */
export function bikeCarbsPerHour(s: FuelSetup, date: string): number {
  const { from, to, startG, endG } = s.bike;
  if (date <= from) return startG;
  if (date >= to) return endG;
  const t = diffDays(from, date) / (diffDays(from, to) || 1);
  return Math.round((startG + (endG - startG) * t) / 5) * 5;
}
/** Runs take less: 80% of the bike figure, at most 75. */
export const runCarbsPerHour = (s: FuelSetup, date: string) => Math.min(75, Math.round((bikeCarbsPerHour(s, date) * 0.8) / 5) * 5);

// --- Weekly check-in -------------------------------------------------------------------------------------------------

export type Weigh = { day: string; weight_lb: number };
export type CheckIn =
  | { kind: "none"; text: string }
  | { kind: "hold"; text: string; avg: number; goal: number }
  | { kind: "cut"; kcal: number; text: string; avg: number; goal: number }
  | { kind: "add"; kcal: number; text: string; avg: number; goal: number };

/** Phases where no cut is ever proposed. */
const NO_CUT = new Set(["build", "peak", "taper", "race", "recovery", "maintain"]);

export function avgWeight(weights: Weigh[], today: string): { avg: number; n: number } | null {
  const w = weights.filter((x) => x.day <= today && x.day > addDays(today, -7));
  return w.length ? { avg: Math.round((w.reduce((n, x) => n + x.weight_lb, 0) / w.length) * 10) / 10, n: w.length } : null;
}

/**
 * One proposed adjustment at a time, 150-300 kcal, carbs first. A performance flag beats the scale and proposes adding
 * fuel. Cuts only in Base, only on Rest and Light days, and never toward a weight under the floor.
 */
export function weeklyCheckIn(opts: { s: FuelSetup; today: string; phase: string; weights: Weigh[]; flags: string[] }): CheckIn {
  const { s, today, phase } = opts;
  const a = avgWeight(opts.weights, today);
  if (!a) return { kind: "none", text: "Log a few weigh-ins this week and the check-in has something to read." };
  const goal = goalLbOn(s, today);
  const fl = floorLb(s);
  if (opts.flags.length) {
    const step = s.cutKcal > 0 ? Math.min(s.cutKcal, 150) : 150;
    return { kind: "add", kcal: step, avg: a.avg, goal, text: s.cutKcal > 0 ? `${opts.flags.join(" and ")}. Remove ${step} kcal of the cut on Rest and Light days (carbs back in).` : `${opts.flags.join(" and ")}. Add ${step} kcal of carbs on Quality and Long days. Performance comes before the scale.` };
  }
  // Creatine pulls 1-2 lb of water into muscle in the first weeks. That is not fat, so the scale gets 1.5 lb of slack until then.
  const water = s.creatineStart && today >= s.creatineStart && diffDays(s.creatineStart, today) <= 28 ? 1.5 : 0;
  const over = a.avg - goal - water;
  if (over > 0.8 && !NO_CUT.has(phase)) {
    if (a.avg - 1 <= fl) return { kind: "hold", avg: a.avg, goal, text: `${a.avg} lb is near your ${fl} lb floor (${s.floorPct}% body fat). No cut.` };
    const next = Math.min(300, (s.cutKcal || 0) + 150);
    if (next === s.cutKcal) return { kind: "hold", avg: a.avg, goal, text: `${a.avg} lb vs a goal of ${goal}. The cut is already at the 300 kcal maximum. Hold and re-check next week.` };
    return { kind: "cut", kcal: next, avg: a.avg, goal, text: `${a.avg} lb vs a goal of ${goal}. Take ${next - (s.cutKcal || 0)} kcal out of Rest and Light day carbs (cut total ${next}). Long and Quality days stay fully fuelled.` };
  }
  if (over > 0.8) return { kind: "hold", avg: a.avg, goal, text: `${a.avg} lb vs a goal of ${goal}. You're in ${phase}, so there are no cuts. Fuelling stays as is.` };
  if (over < -1.5) return { kind: "add", kcal: 150, avg: a.avg, goal, text: `${a.avg} lb is ${Math.abs(Math.round(over * 10) / 10)} lb under the goal of ${goal}. Add 150 kcal of carbs.` };
  return { kind: "hold", avg: a.avg, goal, text: `${a.avg} lb vs a goal of ${goal}. On track. No change.` };
}

// --- Fuel kit: the products the on-bike and run plans are built from -------------------------------------------------

/** Per-unit carbs. Typical values until the product labels are confirmed in the app. */
export const KIT = { gelG: 23, waffleG: 19, nuunSodiumMg: 300 };

/** The bike pattern for a carb rate: waffles with gels early (first two hours), gels late, Nuun in every bottle. */
export function bikeKitText(gph: number): string {
  const gels = (g: number) => Math.max(0, Math.round(g / KIT.gelG));
  const early = `1 waffle (~${KIT.waffleG} g) + ${gels(gph - KIT.waffleG)} gel${gels(gph - KIT.waffleG) === 1 ? "" : "s"}`;
  const late = `${gels(gph)} gels`;
  return `First two hours each hour: ${early}. After that: ${late} an hour. Nuun in every bottle (about ${KIT.nuunSodiumMg} mg sodium a tab; confirm on the label).`;
}

/** The run pattern: a gel on the clock, Nuun or water at aid stations. */
export const RUN_KIT_TEXT = "Gel every 25-30 min by the clock, not hunger. Nuun or water at aid stations.";
