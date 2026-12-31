import { KIT, bikeCarbsPerHour, dayType, runCarbsPerHour, type DayType, type FuelSetup } from "./fuel-plan";
import { have, isUseSoon, itemMacros, type PantryItem } from "./pantry";
import { timeLabel } from "./day-plan";
import type { Profile } from "./types";

/**
 * Food around training, from what is in the pantry. Every suggestion is a specific item, an amount in servings,
 * a time and its macros. Nothing here writes anything: logging and pantry deduction are separate, explicit taps.
 */

export type FuelSession = { id: string; title: string; sport: string; minutes: number; start: number | null };
export type When = "before" | "during" | "after" | "between";
export type M4 = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
export type FuelPick = M4 & { pantryId: string | null; name: string; servings: number; label: string; short: boolean; guessed: boolean };
export type FuelOption = { picks: FuelPick[]; totals: M4; missing: string[] };
export type FuelSlot = { id: string; when: When; title: string; timeText: string; why: string; goal: { carbs: number; protein: number }; options: FuelOption[] };
export type SessionFuel = { slots: FuelSlot[]; around: M4; notes: string[] };

const r1 = (n: number) => Math.round(n * 10) / 10;
const zero = (): M4 => ({ calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
const add = (a: M4, b: M4): M4 => ({ calories: a.calories + b.calories, protein_g: a.protein_g + b.protein_g, carbs_g: a.carbs_g + b.carbs_g, fat_g: a.fat_g + b.fat_g });
const round = (m: M4): M4 => ({ calories: Math.round(m.calories), protein_g: Math.round(m.protein_g), carbs_g: Math.round(m.carbs_g), fat_g: Math.round(m.fat_g) });
const half = (n: number) => Math.round(n * 2) / 2;

// --- Phase rule ---------------------------------------------------------------------------------------------------------

/** A small deficit is allowed in Base only. Build, Peak, taper and race week are fully fuelled. */
export const deficitAllowed = (phase: string | null | undefined): boolean => phase === "base" || !phase;

/** The profile with the fuel plan's deficit switched off, for days where the phase forbids one. */
export function withoutDeficit(profile: Profile | null): Profile | null {
  const prefs = profile?.plan_prefs as { fuel?: { cutKcal?: number } } | null | undefined;
  if (!profile || !prefs?.fuel || !prefs.fuel.cutKcal) return profile;
  return { ...profile, plan_prefs: { ...prefs, fuel: { ...prefs.fuel, cutKcal: 0 } } } as Profile;
}

// --- Food roles ---------------------------------------------------------------------------------------------------------

export type Role = "carb" | "protein" | "mix";

/** What a pantry food is good for around training, from its per-serving macros. Null when it is neither. */
export function roleOf(m: M4): Role | null {
  if (m.protein_g >= 12 && m.carbs_g >= 20) return "mix";
  if (m.protein_g >= 15 && m.carbs_g <= 20) return "protein";
  if (m.carbs_g >= 15 && m.fat_g <= 10 && m.protein_g <= 12) return "carb";
  return null;
}

const PORTABLE = /\b(gels?|chews?|waffles?|bars?|dates?|raisins?|figs?|bananas?|honey|drinks?|nuun|crackers?|pretzels?|fruit|applesauce|puree|rice cakes?)\b/i;

type Cand = { p: PantryItem; m: M4; guessed: boolean; role: Role };

function candidates(pantry: PantryItem[]): Cand[] {
  const out: Cand[] = [];
  for (const p of pantry) {
    if (!have(p)) continue;
    const it = itemMacros(p);
    if (it.none) continue;
    const role = roleOf(it.m);
    if (role) out.push({ p, m: it.m, guessed: it.guessed, role });
  }
  return out;
}

const pick = (c: Cand, servings: number): FuelPick => ({
  pantryId: c.p.id,
  name: c.p.name,
  servings,
  label: `${servings} × ${c.p.serving_label ?? "serving"}`,
  calories: r1(c.m.calories * servings),
  protein_g: r1(c.m.protein_g * servings),
  carbs_g: r1(c.m.carbs_g * servings),
  fat_g: r1(c.m.fat_g * servings),
  short: c.p.qty < servings,
  guessed: c.guessed,
});

const sum = (picks: FuelPick[]): M4 => round(picks.reduce<M4>((t, p) => add(t, p), zero()));

/** Rank: use-soon first, then the fewest servings that reach the goal without going over 4. */
function ranked(cs: Cand[], key: "carbs_g" | "protein_g", goal: number, today: string): Cand[] {
  const score = (c: Cand) => {
    const per = c.m[key] || 1;
    const n = goal / per;
    return (isUseSoon(c.p, today) ? -100 : 0) + Math.abs(n - Math.max(1, Math.round(n)));
  };
  return cs.slice().sort((a, b) => score(a) - score(b) || a.p.name.localeCompare(b.p.name));
}

const need = (goal: number, per: number) => Math.min(4, Math.max(0.5, half(goal / Math.max(per, 1))));

/** Up to three options for a carb and protein goal. Variant i uses the i-th best food in each role. */
export function buildOptions(opts: { goal: { carbs: number; protein: number }; pantry: PantryItem[]; today: string; portable?: boolean; carbOnly?: boolean }): FuelOption[] {
  const { goal, today } = opts;
  let cs = candidates(opts.pantry);
  if (opts.portable) cs = cs.filter((c) => PORTABLE.test(c.p.name));
  const carbs = ranked(cs.filter((c) => c.role === "carb" || (!opts.portable && c.role === "mix")), "carbs_g", goal.carbs, today);
  const prots = opts.carbOnly || goal.protein < 8 ? [] : ranked(cs.filter((c) => c.role === "protein" || c.role === "mix"), "protein_g", goal.protein, today);
  const options: FuelOption[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const picks: FuelPick[] = [];
    const c = carbs[i] ?? (i === 0 ? undefined : carbs[0]);
    if (c && goal.carbs > 0) picks.push(pick(c, need(goal.carbs, c.m.carbs_g)));
    const got = picks.reduce((n, x) => n + x.protein_g, 0);
    if (!opts.carbOnly && goal.protein - got >= 8) {
      const pr = prots.find((x) => !picks.some((q) => q.pantryId === x.p.id) && prots.indexOf(x) >= (i === 0 ? 0 : Math.min(i, prots.length - 1))) ?? prots.find((x) => !picks.some((q) => q.pantryId === x.p.id));
      if (pr) picks.push(pick(pr, need(goal.protein - got, pr.m.protein_g)));
    }
    if (!picks.length) continue;
    const key = picks.map((p) => p.pantryId).join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const t = sum(picks);
    const missing: string[] = [];
    if (goal.carbs >= 10 && t.carbs_g < goal.carbs * 0.6) missing.push(opts.portable ? "Energy gels or chews" : "Bananas or white rice");
    if (!opts.carbOnly && goal.protein >= 15 && t.protein_g < goal.protein * 0.6) missing.push("Greek yogurt or chicken");
    options.push({ picks, totals: t, missing });
  }
  if (!options.length) {
    const missing = [goal.carbs >= 10 ? (opts.portable ? "Energy gels or chews" : "Bananas or white rice") : null, !opts.carbOnly && goal.protein >= 15 ? "Greek yogurt or chicken" : null].filter((x): x is string => !!x);
    options.push({ picks: [], totals: zero(), missing });
  }
  return options;
}

// --- Needs per session ------------------------------------------------------------------------------------------------

const CARB_PRE: Record<DayType, number> = { rest: 0, light: 0.5, standard: 0.75, quality: 1, long: 1.5 };
const CARB_POST: Record<DayType, number> = { rest: 0, light: 0.4, standard: 0.7, quality: 1, long: 1.2 };

const kgOf = (lb: number) => lb / 2.2046;
const endsAt = (s: FuelSession) => (s.start === null ? null : s.start + s.minutes);

type Need = { type: DayType; preC: number; postC: number; postP: number; during: { gph: number; total: number } | null };

function needFor(s: FuelSession, kg: number, date: string, setup: FuelSetup | null): Need | null {
  if (s.minutes < 40 || s.sport === "mobility") return null;
  const type = dayType([{ sport: s.sport, title: s.title, planned_duration_min: s.minutes }]);
  const protein = Math.min(45, Math.max(20, Math.round(0.4 * kg)));
  const gph = s.sport === "bike" ? (setup ? bikeCarbsPerHour(setup, date) : 60) : s.sport === "run" ? (setup ? runCarbsPerHour(setup, date) : 50) : 0;
  const longEnough = s.minutes >= (type === "quality" ? 60 : 75);
  const during = gph > 0 && longEnough ? { gph, total: Math.round((gph * s.minutes) / 60 / 5) * 5 } : null;
  return { type, preC: Math.round(CARB_PRE[type] * kg), postC: Math.round(CARB_POST[type] * kg), postP: protein, during };
}

const BETWEEN_GAP_MIN = 4 * 60;

/**
 * The fuel plan for one day's sessions. Back-to-back sessions (a gap under four hours, or no times set) share one
 * "between" meal that is counted once, not as an "after" plus a "before".
 */
export function sessionFuel(a: { sessions: FuelSession[]; pantry: PantryItem[]; setup: FuelSetup | null; date: string; today: string; weightLb: number }): SessionFuel {
  const kg = kgOf(a.weightLb);
  const live = a.sessions.slice().sort((x, y) => (x.start ?? 9999) - (y.start ?? 9999));
  const notes: string[] = [];
  const slots: FuelSlot[] = [];
  const needs = live.map((s) => needFor(s, kg, a.date, a.setup));
  const fed = live.filter((_, i) => needs[i]);
  const idx = (s: FuelSession) => live.indexOf(s);

  const closeNext = (s: FuelSession, nxt: FuelSession | undefined) => {
    if (!nxt) return false;
    const e = endsAt(s);
    return e === null || nxt.start === null || nxt.start - e < BETWEEN_GAP_MIN;
  };

  fed.forEach((s, k) => {
    const n = needs[idx(s)]!;
    const nxt = fed[k + 1];
    const prev = fed[k - 1];
    const joinedBefore = prev ? closeNext(prev, s) : false;
    const joinedAfter = closeNext(s, nxt);
    const tm = (min: number | null, text: string) => (min === null ? text : `${timeLabel(((min % 1440) + 1440) % 1440)}`);

    if (!joinedBefore && n.preC > 0) {
      const lead = n.type === "long" ? 90 : 60;
      slots.push({ id: `${s.id}:before`, when: "before", title: `Before ${s.title}`, timeText: s.start === null ? `${lead - 30}–${lead} min before` : `${tm(s.start - lead, "")} (${lead} min before)`, why: n.type === "long" ? "Long session: fill the tank with easy carbs." : "Easy carbs, low fat and fibre.", goal: { carbs: n.preC, protein: 0 }, options: buildOptions({ goal: { carbs: n.preC, protein: 0 }, pantry: a.pantry, today: a.today, carbOnly: true }) });
    }
    if (n.during) {
      const first = s.start === null ? "from minute 20" : `from ${tm(s.start + 20, "")}`;
      const per = Math.max(1, Math.round(n.during.gph / 2));
      slots.push({ id: `${s.id}:during`, when: "during", title: `During ${s.title}`, timeText: `${first}, every 30 min`, why: `${n.during.gph} g carbs an hour, about ${n.during.total} g in all (${per} g every 30 min). Gel is ~${KIT.gelG} g.`, goal: { carbs: n.during.total, protein: 0 }, options: buildOptions({ goal: { carbs: n.during.total, protein: 0 }, pantry: a.pantry, today: a.today, portable: true, carbOnly: true }) });
    }
    if (joinedAfter && nxt) {
      const nn = needs[idx(nxt)]!;
      const carbs = Math.max(n.postC, nn.preC);
      const e = endsAt(s);
      slots.push({ id: `${s.id}:between`, when: "between", title: `Between ${s.title} and ${nxt.title}`, timeText: e === null ? "within 30 min of finishing" : `${tm(e + 20, "")} (within 30 min of finishing)`, why: "One meal covers recovery from the first session and fuel for the second. Counted once.", goal: { carbs, protein: n.postP }, options: buildOptions({ goal: { carbs, protein: n.postP }, pantry: a.pantry, today: a.today }) });
    } else if (!joinedAfter) {
      const e = endsAt(s);
      slots.push({ id: `${s.id}:after`, when: "after", title: `After ${s.title}`, timeText: e === null ? "within 30–60 min of finishing" : `${tm(e + 30, "")} (within 60 min of finishing)`, why: "Protein plus carbs to restart recovery.", goal: { carbs: n.postC, protein: n.postP }, options: buildOptions({ goal: { carbs: n.postC, protein: n.postP }, pantry: a.pantry, today: a.today }) });
    }
  });

  if (fed.length === 0) notes.push("No session long enough to need fuelling around it.");
  const around = round(slots.reduce<M4>((t, sl) => add(t, sl.options[0]?.totals ?? zero()), zero()));
  return { slots, around, notes };
}
