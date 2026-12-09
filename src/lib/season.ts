import { addDays, diffDays, startOfWeek, weekdayIndex } from "./dates";
import { familyOf, PEAKS, raceDay, sessionsFor, shakeout, strength, type Draft, type Phase, type PlannedWorkout } from "./plan";
import type { RaceType } from "./types";
import { sanitizeTemplate, type WeekTemplate } from "./week-template";
import { sanitizeFuel, type FuelSetup } from "./fuel-plan";
import { fillTemplateWeek, newFillState, PIN_DISCIPLINES, type FillNote, type Pins, type PinnedPlan } from "./template-fill";
import type { Effort, LibCtx } from "./session-library";
import type { HistSession } from "./progression";

/**
 * The Season Plan: one schedule from today to the furthest race. Races are anchors inside it, not owners of plans.
 * Pure functions only (no database), so the whole thing is testable and works the same for guest data.
 */

export type Priority = "A" | "B" | "C";
export type SeasonRace = { id: string; name: string; date: string; type: RaceType; priority: Priority };
export type SeasonPhase = "base" | "build" | "peak" | "taper" | "race" | "recovery" | "maintain";

export const SEASON_PHASE_LABEL: Record<SeasonPhase, string> = {
  base: "Base",
  build: "Build",
  peak: "Peak",
  taper: "Taper",
  race: "Race week",
  recovery: "Recovery",
  maintain: "Maintain",
};

export type SeasonPrefs = {
  /** Weekdays (Monday = 0) the user can train. */
  days: number[];
  /** Weekdays that are always rest, even when listed in `days`. */
  restDays: number[];
  /** Weekdays a swim can happen. */
  poolDays: number[];
  maxHours: number;
  sessionsPerWeek: number;
  longDay: number;
  /** 0 = all strength, 100 = all endurance. */
  emphasis: number;
  maintainStrength: boolean;
  twoADays: boolean;
  deloadEvery: 3 | 4;
  missed: "shift" | "drop" | "gap";
  rebuild: "ask" | "auto";
  /**
   * A fixed strength split: which weekday (Monday = 0) holds the push, pull and legs session. When set it replaces the
   * plan's own strength sessions, whatever the strength-to-endurance slider says. Null lets the plan decide.
   */
  split: { push: number; pull: number; legs: number } | null;
  /**
   * The weekly template: which session sits in each AM and PM slot, plus work blackouts. When set it is the shape of
   * every week and replaces training days, sessions per week, pool days, the split and the emphasis slider.
   */
  template: WeekTemplate | null;
  /** The athlete's own plan for a discipline, followed in place of generated sessions. */
  pins: Pins;
  /** The athlete's own exercises per movement, first choice first. */
  library: Record<string, string[]>;
  /** Exercises the athlete swapped, remembered for future weeks: original name to replacement. */
  subs: Record<string, string>;
  /** Where the athlete trains, for weather checks. Not part of the plan itself. */
  weather: { lat: number; lon: number; label: string } | null;
  /** Dated phase blocks that replace the computed phases for the weeks they cover (the athlete's own season structure). */
  blocks: SeasonBlock[] | null;
  /** The weekly templates for Build/Peak and for the taper. The base `template` is used for every other phase. */
  templateBuild: WeekTemplate | null;
  templateTaper: WeekTemplate | null;
  /** Weekdays with no cardio at all (a recovery day). Only strength can sit there. */
  noCardio: number[];
  /** Weekdays a swim may be scheduled. Null means any. */
  swimDays: number[] | null;
  /** Weekday work blocks the day, so both slots are after-work stacks: the swim goes before the gym, and the gym after it is short. */
  afterWork: boolean;
  /** Fuel targets setup. Not part of the plan's shape. */
  fuel: FuelSetup | null;
};

export type SeasonBlock = { from: string; to: string; phase: SeasonPhase };

export const DEFAULT_SEASON_PREFS: SeasonPrefs = {
  days: [0, 1, 2, 3, 4, 5],
  restDays: [],
  poolDays: [1, 3],
  maxHours: 10,
  sessionsPerWeek: 6,
  longDay: 5,
  emphasis: 50,
  maintainStrength: true,
  twoADays: false,
  deloadEvery: 4,
  missed: "drop",
  rebuild: "ask",
  split: null,
  template: null,
  pins: {},
  library: {},
  subs: {},
  weather: null,
  blocks: null,
  templateBuild: null,
  templateTaper: null,
  noCardio: [],
  swimDays: null,
  afterWork: false,
  fuel: null,
};

const dayList = (v: unknown, fallback: number[]): number[] => {
  if (!Array.isArray(v)) return fallback;
  return [...new Set(v.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
};
const clamp = (n: unknown, lo: number, hi: number, fb: number) => {
  const x = Number(n);
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fb;
};

/**
 * Reads the split from the settings form. Choosing Push / Pull / Legs needs three different days, and a clash used to
 * be dropped silently (the setting just stayed off). Now it comes back as a message and nothing is saved.
 */
export function splitFromForm(mode: unknown, days: { push: unknown; pull: unknown; legs: unknown }): { split: SeasonPrefs["split"] } | { error: string } {
  if (mode !== "ppl") return { split: null };
  const split = splitOf(days);
  return split ? { split } : { error: "Push, Pull and Legs each need their own day. Pick three different days. Nothing was saved." };
}

const splitOf = (v: unknown): SeasonPrefs["split"] => {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const day = (x: unknown) => (x === null || x === undefined || x === "" ? NaN : Number(x));
  const push = day(o.push);
  const pull = day(o.pull);
  const legs = day(o.legs);
  const ok = [push, pull, legs].every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  // Three different days: two sessions can't share one.
  return ok && new Set([push, pull, legs]).size === 3 ? { push, pull, legs } : null;
};

const short = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

function pinsOf(v: unknown): Pins {
  const out: Pins = {};
  if (!v || typeof v !== "object") return out;
  for (const d of PIN_DISCIPLINES) {
    const raw = (v as Record<string, unknown>)[d] as { name?: unknown; sessions?: unknown } | undefined;
    if (!raw || !Array.isArray(raw.sessions)) continue;
    const sessions = raw.sessions
      .slice(0, 12)
      .map((x: Record<string, unknown>) => {
        const title = short(x?.title, 80);
        if (!title) return null;
        const minutes = Number(x.minutes);
        const exercises = Array.isArray(x.exercises)
          ? x.exercises.slice(0, 14).map((e: Record<string, unknown>) => ({ name: short(e?.name, 60), sets: Number.isFinite(Number(e?.sets)) ? Math.min(12, Math.max(1, Math.round(Number(e.sets)))) : undefined, reps: Number.isFinite(Number(e?.reps)) ? Math.min(100, Math.max(1, Math.round(Number(e.reps)))) : undefined, weight_lb: Number(e?.weight_lb) > 0 ? Math.min(2000, Number(e.weight_lb)) : undefined })).filter((e) => e.name)
          : undefined;
        return { title, ...(minutes > 0 ? { minutes: Math.min(600, Math.round(minutes)) } : {}), ...(exercises?.length ? { exercises } : {}), ...(short(x.detail, 300) ? { detail: short(x.detail, 300) } : {}) };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
    if (sessions.length) out[d] = { name: short(raw.name, 40) || `My ${d} plan`, sessions } as PinnedPlan;
  }
  return out;
}

const mapOf = (v: unknown, valueOf: (x: unknown) => string[] | string | null, max = 40): Record<string, never> => {
  const out: Record<string, unknown> = {};
  if (!v || typeof v !== "object") return out as Record<string, never>;
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, max)) {
    const val = valueOf(x);
    if (val && k.length <= 60 && (typeof val === "string" || val.length)) out[k] = val;
  }
  return out as Record<string, never>;
};

const PHASES: SeasonPhase[] = ["base", "build", "peak", "taper", "race", "recovery", "maintain"];
const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
function blocksOf(v: unknown): SeasonBlock[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.filter((b): b is SeasonBlock => !!b && isDay(b.from) && isDay(b.to) && b.from <= b.to && PHASES.includes(b.phase)).slice(0, 40).map((b) => ({ from: b.from, to: b.to, phase: b.phase }));
  return out.length ? out.sort((a, b) => (a.from < b.from ? -1 : 1)) : null;
}

function weatherOf(v: unknown): SeasonPrefs["weather"] {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const lat = Number(o.lat);
  const lon = Number(o.lon);
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, label: short(o.label, 60) || "Your location" } : null;
}

/** Fills gaps and clamps anything stored or submitted. Always returns a usable set of preferences. */
export function sanitizeSeasonPrefs(input: unknown, legacy?: { days?: number[]; longDay?: number } | null): SeasonPrefs {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_SEASON_PREFS;
  const restDays = dayList(o.restDays, d.restDays);
  let days = dayList(o.days, legacy?.days?.length ? dayList(legacy.days, d.days) : d.days).filter((x) => !restDays.includes(x));
  if (days.length < 2) days = d.days.filter((x) => !restDays.includes(x));
  if (days.length < 2) days = [0, 2, 4];
  const longRaw = Number(o.longDay ?? legacy?.longDay);
  const longDay = days.includes(longRaw) ? longRaw : days[days.length - 1];
  return {
    days,
    restDays,
    poolDays: dayList(o.poolDays, d.poolDays),
    maxHours: clamp(o.maxHours, 2, 30, d.maxHours),
    sessionsPerWeek: Math.round(clamp(o.sessionsPerWeek, 2, 14, d.sessionsPerWeek)),
    longDay,
    emphasis: Math.round(clamp(o.emphasis, 0, 100, d.emphasis)),
    maintainStrength: o.maintainStrength === undefined ? d.maintainStrength : o.maintainStrength === true || o.maintainStrength === "on",
    twoADays: o.twoADays === true || o.twoADays === "on",
    deloadEvery: Number(o.deloadEvery) === 3 ? 3 : 4,
    missed: o.missed === "shift" || o.missed === "gap" ? o.missed : "drop",
    rebuild: o.rebuild === "auto" ? "auto" : "ask",
    split: splitOf(o.split),
    template: sanitizeTemplate(o.template),
    pins: pinsOf(o.pins),
    library: mapOf(o.library, (x) => (Array.isArray(x) ? x.map((y) => short(y, 60)).filter(Boolean).slice(0, 8) : null)),
    subs: mapOf(o.subs, (x) => short(x, 60) || null),
    weather: weatherOf(o.weather),
    blocks: blocksOf(o.blocks),
    templateBuild: sanitizeTemplate(o.templateBuild),
    templateTaper: sanitizeTemplate(o.templateTaper),
    noCardio: dayList(o.noCardio, []),
    swimDays: Array.isArray(o.swimDays) ? dayList(o.swimDays, []) : null,
    afterWork: o.afterWork === true,
    fuel: sanitizeFuel(o.fuel),
  };
}

export type SeasonWeek = {
  index: number;
  weekStart: string;
  weekEnd: string;
  phase: SeasonPhase;
  factor: number;
  /** The race this week builds toward. */
  targetId: string;
  /** Position inside the stretch toward that race. */
  segWeek: number;
  segTotal: number;
  /** Every race that falls in this week. */
  raceIds: string[];
  note?: string;
};

export type RaceRole = { role: Priority; label: string; taper: string };

export type SeasonSession = PlannedWorkout & { race_id: string | null; phase: SeasonPhase };

export type SeasonPlan = {
  start: string;
  end: string | null;
  weeks: SeasonWeek[];
  sessions: SeasonSession[];
  roles: Record<string, RaceRole>;
  /** True when no race is ahead: the plan is an off-season placeholder with no sessions. */
  offSeason: boolean;
  /** What the weekly template couldn't hold, what was scaled for deloads and tapers, and what a blackout left unplaced. */
  notes: PlanNote[];
};
export type PlanNote = { weekStart: string; phase: SeasonPhase; note: FillNote };

const RANK: Record<Priority, number> = { A: 0, B: 1, C: 2 };

export function raceRole(race: Pick<SeasonRace, "priority" | "type">): RaceRole {
  if (race.priority === "A") {
    const n = PEAKS[race.type].taperWeeks;
    return { role: "A", label: "Peak target", taper: `Full taper, ${n} ${n === 1 ? "week" : "weeks"}, then a recovery week at about half volume` };
  }
  if (race.priority === "B") return { role: "B", label: "Secondary peak", taper: "Mini-taper over the final 3 days, race week at about 75%, the week after at about 85%" };
  return { role: "C", label: "Train-through", taper: "No taper. The race replaces that week's hard or long session" };
}

/** The races the season is built toward, in order: the best remaining race (priority, then soonest), then the best after it, and so on. */
export function targetChain(races: SeasonRace[], today: string): SeasonRace[] {
  const future = races.filter((r) => r.date >= today);
  const out: SeasonRace[] = [];
  let cutoff = "";
  for (;;) {
    const rest = future.filter((r) => r.date > cutoff);
    if (!rest.length) break;
    const t = [...rest].sort((a, b) => RANK[a.priority] - RANK[b.priority] || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];
    out.push(t);
    cutoff = t.date;
  }
  return out;
}

const weeksBetween = (a: string, b: string) => Math.round(diffDays(a, b) / 7);

type WeekDraft = { phase: SeasonPhase; factor: number; targetId: string; note?: string };

/** Volume factors for a block of training weeks: a steady ramp of at most 10% a week, with a deload at the chosen cadence. */
export function rampFactors(count: number, deloadEvery: number, deload: boolean): { factor: number; deload: boolean }[] {
  if (count <= 0) return [];
  const isDeload = (i: number) => deload && count > deloadEvery && (i + 1) % deloadEvery === 0 && i < count - 1;
  const loads = Array.from({ length: count }, (_, i) => i).filter((i) => !isDeload(i));
  const start = Math.max(0.62, Math.pow(1.1, -(loads.length - 1)));
  const r = loads.length > 1 ? Math.pow(1 / start, 1 / (loads.length - 1)) : 1;
  const out: { factor: number; deload: boolean }[] = [];
  let k = 0;
  let last = start;
  for (let i = 0; i < count; i++) {
    if (isDeload(i)) out.push({ factor: Math.round(last * 0.65 * 100) / 100, deload: true });
    else {
      last = start * Math.pow(r, k++);
      out.push({ factor: Math.round(last * 100) / 100, deload: false });
    }
  }
  return out;
}

const TAPER_STEPS: Record<number, number[]> = { 1: [0.5], 2: [0.65, 0.5], 3: [0.75, 0.6, 0.5] };
const taperSteps = (n: number) => TAPER_STEPS[n] ?? [...Array(Math.max(0, n - 3)).fill(0.85), ...TAPER_STEPS[3]];

/**
 * The athlete's own season structure laid over the computed weeks. Each block names a phase for the Monday-start weeks
 * it covers. Consecutive base/build/peak blocks share one ramp (at most 10% a week, deload on the chosen cadence),
 * so volume climbs across Base into Build and Peak; taper weeks step down, the last taper week is the race week, and
 * a recovery block runs at about half volume rising to 70%. Weeks outside every block keep the computed phase.
 */
function applyBlocks(drafts: (WeekDraft | null)[], first: string, blocks: SeasonBlock[], deloadEvery: number) {
  const weekOf = (date: string) => Math.floor(diffDays(first, startOfWeek(date)) / 7);
  const weekly: { i: number; phase: SeasonPhase }[] = [];
  for (const b of blocks) for (let i = weekOf(b.from); i <= weekOf(b.to); i++) weekly.push({ i, phase: b.phase });
  const phaseOfI = new Map(weekly.map((w) => [w.i, w.phase]));
  const idx = [...phaseOfI.keys()].sort((a, b) => a - b);
  let g = 0;
  while (g < idx.length) {
    const ph = phaseOfI.get(idx[g])!;
    if (ph === "base" || ph === "build" || ph === "peak") {
      // A run of consecutive training weeks.
      let h = g;
      while (h + 1 < idx.length && idx[h + 1] === idx[h] + 1 && ["base", "build", "peak"].includes(phaseOfI.get(idx[h + 1])!)) h++;
      const count = h - g + 1;
      const ramp = rampFactors(count, deloadEvery, true);
      for (let k = 0; k < count; k++) {
        const d = drafts[idx[g + k]];
        if (d) {
          d.phase = phaseOfI.get(idx[g + k])!;
          // Peak weeks are the ones that matter: a deload that lands on one gives way to a small step up.
          const lift = ramp[k].deload && d.phase === "peak";
          d.factor = lift ? Math.min(1, Math.round((ramp.slice(0, k).reverse().find((r) => !r.deload)?.factor ?? 0.9) * 1.04 * 100) / 100) : ramp[k].factor;
          d.note = ramp[k].deload && !lift ? "Deload week" : undefined;
        }
      }
      g = h + 1;
    } else if (ph === "taper" || ph === "race") {
      let h = g;
      while (h + 1 < idx.length && idx[h + 1] === idx[h] + 1 && ["taper", "race"].includes(phaseOfI.get(idx[h + 1])!)) h++;
      const count = h - g + 1;
      const steps = taperSteps(count);
      for (let k = 0; k < count; k++) {
        const d = drafts[idx[g + k]];
        if (d) {
          d.phase = k === count - 1 ? "race" : "taper";
          d.factor = steps[k];
          d.note = k === count - 1 ? d.note ?? "Race week" : "Taper";
        }
      }
      g = h + 1;
    } else {
      const d = drafts[idx[g]];
      if (d) {
        d.phase = ph;
        d.factor = ph === "recovery" ? (weekly.filter((w) => w.phase === "recovery" && w.i < idx[g]).length === 0 || phaseOfI.get(idx[g] - 1) !== "recovery" ? 0.35 : 0.45) : 0.8;
        d.note = ph === "recovery" ? d.note ?? "Recovery week" : d.note;
      }
      g++;
    }
  }
}

/** Phase and volume for every calendar week (Monday start) from today's week to the furthest race's week. */
export function seasonWeeks(races: SeasonRace[], today: string, prefs: SeasonPrefs): SeasonWeek[] {
  const chain = targetChain(races, today);
  if (!chain.length) return [];
  const first = startOfWeek(today);
  const total = weeksBetween(first, startOfWeek(chain[chain.length - 1].date)) + 1;
  const drafts: (WeekDraft | null)[] = Array(total).fill(null);
  const segOf: { from: number; to: number }[] = [];

  let cursor = 0;
  let prev: SeasonRace | null = null;
  chain.forEach((t) => {
    const rw = weeksBetween(first, startOfWeek(t.date));
    if (rw < cursor) return; // same week as the previous target: it is an anchor, not a new stretch
    const from = cursor;
    if (prev && prev.priority !== "C" && cursor <= rw) {
      drafts[cursor] = { phase: "recovery", factor: prev.priority === "A" ? 0.5 : 0.85, targetId: t.id, note: `Recovery after ${prev.name}` };
      cursor++;
    }
    const gap = rw - cursor + 1;
    if (gap > 0) {
      const maintain = !!prev && diffDays(prev.date, t.date) < 28;
      const taperN = t.priority === "A" ? Math.min(PEAKS[t.type].taperWeeks, gap) : 0;
      const miniRace = t.priority === "B" ? 1 : 0;
      const trainN = gap - taperN - miniRace;
      let phases: { phase: SeasonPhase; factor: number; note?: string }[];
      if (maintain) {
        phases = Array.from({ length: trainN }, () => ({ phase: "maintain" as SeasonPhase, factor: 0.8, note: undefined }));
      } else {
        const peakW = trainN >= 5 ? Math.max(1, Math.floor(trainN * 0.2)) : 0;
        const baseW = trainN >= 3 ? Math.floor(trainN * 0.4) : 0;
        const ramp = rampFactors(trainN, prefs.deloadEvery, true);
        phases = ramp.map((r, i) => ({ phase: (i < baseW ? "base" : i < trainN - peakW ? "build" : "peak") as SeasonPhase, factor: r.factor, note: r.deload ? "Deload week" : undefined }));
      }
      phases.forEach((p) => {
        drafts[cursor] = { ...p, targetId: t.id };
          cursor++;
      });
      if (miniRace) {
        drafts[cursor] = { phase: "race", factor: 0.75, targetId: t.id, note: `Race week: ${t.name}` };
          cursor++;
      }
      if (taperN) {
        const steps = taperSteps(taperN);
        for (let j = 0; j < taperN; j++) {
          const last = j === taperN - 1;
          drafts[cursor] = { phase: last ? "race" : "taper", factor: steps[j], targetId: t.id, note: last ? `Race week: ${t.name}` : `Taper for ${t.name}` };
              cursor++;
        }
      }
    }
    segOf.push({ from, to: cursor - 1 });
    prev = t;
  });

  // A race that is not the target of its stretch: lighter week for it (B) and the week after.
  const targetIds = new Set(chain.map((t) => t.id));
  for (const r of races) {
    if (r.date < today) continue;
    const i = weeksBetween(first, startOfWeek(r.date));
    if (i < 0 || i >= total) continue;
    const d = drafts[i];
    if (!d) continue;
    const isRaceWeekOfTarget = targetIds.has(r.id) && drafts[i]!.targetId === r.id;
    if (isRaceWeekOfTarget) continue;
    if (r.priority === "B" && d.phase !== "taper" && d.phase !== "race") {
      d.factor = Math.round(d.factor * 0.75 * 100) / 100;
      d.note = `Race this week: ${r.name} (B), mini-taper`;
    } else if (r.priority === "C") d.note = d.note ?? `Race this week: ${r.name} (C), trained through`;
    const next = drafts[i + 1];
    if (r.priority === "B" && next && next.phase !== "taper" && next.phase !== "race" && next.phase !== "recovery") {
      next.factor = Math.round(next.factor * 0.85 * 100) / 100;
      next.note = next.note ?? `Recovery after ${r.name} (B)`;
    }
  }

  if (prefs.blocks) applyBlocks(drafts, first, prefs.blocks, prefs.deloadEvery);

  const segStarts = new Map<number, number>();
  const segEnds = new Map<number, number>();
  segOf.forEach((s) => {
    for (let i = s.from; i <= s.to; i++) {
      segStarts.set(i, s.from);
      segEnds.set(i, s.to);
    }
  });
  return drafts.map((d, i) => {
    const w = d!;
    const start = addDays(first, i * 7);
    const end = addDays(start, 6);
    return {
      index: i + 1,
      weekStart: start,
      weekEnd: end,
      phase: w.phase,
      factor: w.factor,
      targetId: w.targetId,
      segWeek: i - (segStarts.get(i) ?? i) + 1,
      segTotal: (segEnds.get(i) ?? i) - (segStarts.get(i) ?? i) + 1,
      raceIds: races.filter((r) => r.date >= start && r.date <= end).map((r) => r.id),
      note: w.note,
    };
  });
}

// --- One week of sessions -------------------------------------------------------------------------------------

type Kind = "long" | "hard" | "swim" | "strength" | "easy";
type Group = { drafts: Draft[]; kind: Kind; order: number; /** A strength split session that must land on this weekday. */ fixedDay?: number };

const HARD = /tempo|intervals|race-pace|sharpener|repeats|simulation|station|long|brick/i;
const PRIORITY: Record<Kind, number> = { long: 100, hard: 80, swim: 60, strength: 50, easy: 30 };

function classify(drafts: Draft[], idx: number): Kind {
  if (drafts[0].sport === "swim") return "swim";
  if (drafts.every((d) => d.sport === "strength")) return "strength";
  if (idx === 5) return "long";
  if (drafts.some((d) => HARD.test(d.title))) return "hard";
  return "easy";
}

export const PHASE_FOR_TEMPLATE: Record<SeasonPhase, Phase> = { base: "base", build: "build", peak: "peak", taper: "taper", race: "taper", recovery: "base", maintain: "build" };

export const isHard = (d: Draft[]) => d.some((x) => HARD.test(x.title) && x.sport !== "strength");

/**
 * Lays one week's sessions onto the available days. Hard sessions get the most space between them, a long session
 * goes on the long day, swims only on pool days, and the weekly session count, strength emphasis and two-a-days
 * settings decide what is kept. Returns sessions by weekday (Monday = 0).
 */
export function layoutSeasonWeek(opts: {
  template: Draft[][];
  family: "run" | "tri" | "hyrox";
  phase: SeasonPhase;
  prefs: SeasonPrefs;
  /** Weekdays that cannot take a session (locked, race, rest). */
  blocked: number[];
  /** Hard sessions are dropped this week for the C-race displacement. */
  displace?: "long" | "quality" | null;
  /** This week's push, pull and legs sessions. Used with prefs.split, in place of the template's strength sessions. */
  split?: { push: Draft; pull: Draft; legs: Draft };
}): Draft[][] {
  const { template, phase, prefs } = opts;
  const out: Draft[][] = Array.from({ length: 7 }, () => []);
  const avail = prefs.days.filter((d) => !prefs.restDays.includes(d) && !opts.blocked.includes(d));
  if (!avail.length) return out;

  // A day with two sessions becomes two groups (one a day), except a deliberate bike-then-run brick.
  let groups: Group[] = template.flatMap((drafts, i) => {
    if (!drafts.length) return [];
    const parts = drafts.length > 1 && !drafts.some((d) => d.title.startsWith("Brick")) ? drafts.map((d) => [d]) : [drafts];
    return parts.map((p) => ({ drafts: p, kind: classify(p, i), order: i }));
  });

  // C race displaces the equivalent session in its week.
  if (opts.displace === "long") groups = groups.filter((g) => g.kind !== "long");
  else if (opts.displace === "quality") {
    const q = groups.find((g) => g.kind === "hard");
    if (q) groups = groups.filter((g) => g !== q);
  }

  // A fixed push/pull/legs split replaces the plan's own strength sessions and ignores the emphasis slider. Legs sit
  // out the taper and race week, which is when heavy leg work would cost the race.
  const split = opts.split && prefs.split ? { drafts: opts.split, days: prefs.split } : null;
  if (split) {
    groups = groups.filter((g) => g.kind !== "strength");
    (["push", "pull", "legs"] as const).forEach((key, i) => {
      if (key === "legs" && (phase === "taper" || phase === "race")) return;
      groups.push({ drafts: [split.drafts[key]], kind: "strength", order: 10 + i, fixedDay: split.days[key] });
    });
  }

  // Strength vs endurance emphasis.
  const strengthGroups = split ? [] : groups.filter((g) => g.kind === "strength");
  const keep = prefs.emphasis <= 35 ? (prefs.maintainStrength ? 1 : phase === "base" ? 1 : 0) : prefs.emphasis >= 66 ? strengthGroups.length : Math.min(2, strengthGroups.length);
  strengthGroups.slice(keep).forEach((g) => (groups = groups.filter((x) => x !== g)));
  if (prefs.emphasis >= 66 && !split) {
    // More strength: keep every strength session, give up one easy cardio session to make room.
    const e = groups.filter((g) => g.kind === "easy");
    if (e.length > 1) groups = groups.filter((g) => g !== e[e.length - 1]);
  }

  // Swims only on pool days.
  const poolAvail = avail.filter((d) => prefs.poolDays.includes(d));
  if (!poolAvail.length) groups = groups.filter((g) => g.kind !== "swim");

  // Trim to what fits: weekly target and available days (twice the days with two-a-days).
  const cap = Math.min(prefs.sessionsPerWeek, prefs.twoADays ? avail.length * 2 : avail.length);
  while (groups.length > cap) {
    // Split sessions are the user's explicit schedule, so they go last.
    const pri = (g: Group) => (g.fixedDay !== undefined ? 70 : PRIORITY[g.kind]);
    const worst = [...groups].sort((a, b) => pri(a) - pri(b) || b.order - a.order)[0];
    groups = groups.filter((g) => g !== worst);
  }

  const free = new Set(avail);
  const hardDays: number[] = [];
  const place = (g: Group, day: number) => {
    out[day] = [...out[day], ...g.drafts];
    free.delete(day);
    if (g.kind === "hard" || g.kind === "long") hardDays.push(day);
  };
  const dist = (day: number) => (hardDays.length ? Math.min(...hardDays.map((h) => Math.abs(h - day))) : 9);

  // Split sessions take their weekday first. A day that is a rest day, locked or a race day skips that session.
  for (const g of groups.filter((x) => x.fixedDay !== undefined)) {
    if (free.has(g.fixedDay!)) place(g, g.fixedDay!);
    else groups = groups.filter((x) => x !== g);
  }

  const long = groups.find((g) => g.kind === "long");
  if (long) {
    const day = free.has(prefs.longDay) ? prefs.longDay : [...free].sort((a, b) => Math.abs(a - prefs.longDay) - Math.abs(b - prefs.longDay))[0];
    place(long, day);
  }
  for (const g of groups.filter((x) => x.kind === "swim")) {
    const cands = [...free].filter((d) => prefs.poolDays.includes(d)).sort((a, b) => dist(b) - dist(a) || a - b);
    if (cands.length) place(g, cands[0]);
    else groups = groups.filter((x) => x !== g);
  }
  for (const g of groups.filter((x) => x.kind === "hard")) {
    const cands = [...free].sort((a, b) => dist(b) - dist(a) || a - b);
    if (cands.length) place(g, cands[0]);
  }
  for (const g of groups.filter((x) => (x.kind === "strength" && x.fixedDay === undefined) || x.kind === "easy")) {
    const cands = [...free].sort((a, b) => a - b);
    if (cands.length) {
      // Keep strength off the day before a hard run/ride where there is a choice.
      const pick = g.kind === "strength" ? (cands.find((d) => !hardDays.includes(d + 1)) ?? cands[0]) : cands[0];
      place(g, pick);
    } else if (prefs.twoADays) {
      // Second session on a day that holds exactly one and no hard session of its own.
      const days = avail.filter((d) => out[d].length > 0 && !isHard(out[d]) && out[d].length === 1);
      const pick = days.sort((a, b) => dist(b) - dist(a))[0];
      if (pick !== undefined) out[pick] = [...out[pick], ...g.drafts];
    }
  }
  return out;
}

// --- The whole plan --------------------------------------------------------------------------------------------

export type MissedSession = PlannedWorkout;

export function generateSeason(opts: {
  races: SeasonRace[];
  today: string;
  prefs: SeasonPrefs;
  /** Dates that already hold a completed session or a session the user added themselves. Nothing is generated on them. */
  lockedDates?: Record<string, number>;
  /** Planned sessions from earlier this week that were not done. Only used when prefs.missed is "shift". */
  missed?: MissedSession[];
  /** Logged sets per exercise (newest first) and how finished sessions were rated, for loads in template weeks. */
  history?: Record<string, HistSession[]>;
  efforts?: Record<string, Effort>;
}): SeasonPlan {
  const { races, today, prefs } = opts;
  const locked = opts.lockedDates ?? {};
  const roles: Record<string, RaceRole> = {};
  for (const r of races) roles[r.id] = raceRole(r);
  const future = races.filter((r) => r.date >= today);
  if (!future.length) return { start: today, end: null, weeks: [], sessions: [], roles, offSeason: true, notes: [] };

  const end = future.reduce((m, r) => (r.date > m ? r.date : m), today);
  const weeks = seasonWeeks(races, today, prefs);
  const byId = new Map(races.map((r) => [r.id, r]));
  const sessions: SeasonSession[] = [];
  const notes: PlanNote[] = [];
  const fillState = newFillState();

  // One race session per date: the highest priority race on that date.
  const raceOnDate = new Map<string, SeasonRace>();
  for (const r of future) {
    const cur = raceOnDate.get(r.date);
    if (!cur || RANK[r.priority] < RANK[cur.priority]) raceOnDate.set(r.date, r);
  }
  const lockedMinutes = (w: SeasonWeek) => Object.entries(locked).filter(([d]) => d >= w.weekStart && d <= w.weekEnd).reduce((a, [, m]) => a + m, 0);

  for (const w of weeks) {
    const target = byId.get(w.targetId)!;
    const family = familyOf(target.type);
    const racesThisWeek = future.filter((r) => r.date >= w.weekStart && r.date <= w.weekEnd);
    const cRace = racesThisWeek.find((r) => r.priority === "C");
    const displace = cRace ? (["marathon", "half_marathon", "triathlon_70_3", "triathlon_140_6", "hyrox_single", "hyrox_doubles"].includes(cRace.type) ? "long" : "quality") : null;

    const blocked: number[] = [];
    for (let dow = 0; dow < 7; dow++) {
      const date = addDays(w.weekStart, dow);
      if (date < today || date > end || locked[date] !== undefined) blocked.push(dow);
      else if (raceOnDate.has(date)) blocked.push(dow);
    }
    const budget = prefs.maxHours * 60 - lockedMinutes(w);
    let f = w.factor;
    let laid: Draft[][] = [];
    const weekTemplate = prefs.template ? (w.phase === "taper" || w.phase === "race" ? prefs.templateTaper ?? prefs.templateBuild ?? prefs.template : w.phase === "build" || w.phase === "peak" || w.phase === "recovery" || w.phase === "maintain" ? prefs.templateBuild ?? prefs.template : prefs.template) : null;
    if (weekTemplate) {
      const deload = w.note === "Deload week";
      const lib: LibCtx = {
        phase: w.phase,
        libPhase: PHASE_FOR_TEMPLATE[w.phase],
        deload,
        factor: w.factor,
        target: { type: target.type, name: target.name, family },
        weeksToTarget: weeksBetween(w.weekStart, startOfWeek(target.date)),
        library: prefs.library,
        subs: prefs.subs,
        // Loads come from logged history, which only means something for the next couple of weeks.
        history: w.weekStart <= addDays(today, 14) ? (opts.history ?? {}) : {},
        efforts: w.weekStart <= addDays(today, 14) ? (opts.efforts ?? {}) : {},
      };
      const pinScale = deload ? { scale: 0.65, reason: "deload week" } : w.phase === "taper" || w.phase === "race" ? { scale: Math.min(1, w.factor), reason: `${SEASON_PHASE_LABEL[w.phase].toLowerCase()} week` } : w.phase === "recovery" ? { scale: Math.min(1, w.factor), reason: "recovery week" } : w.note?.startsWith("Race this week") ? { scale: Math.min(1, w.factor), reason: "race week" } : undefined;
      const fill = fillTemplateWeek({ template: weekTemplate, rules: { noCardio: prefs.noCardio, swimDays: prefs.swimDays, afterWork: prefs.afterWork }, c: lib, blocked: [...new Set([...blocked, ...prefs.restDays])], maxHours: prefs.maxHours, lockedMinutes: lockedMinutes(w), pins: prefs.pins, state: fillState, pinScale });
      laid = fill.days;
      fill.notes.forEach((n) => notes.push({ weekStart: w.weekStart, phase: w.phase, note: n }));
    }
    for (let tries = 0; tries < 14 && !prefs.template; tries++) {
      const ctx = { phase: PHASE_FOR_TEMPLATE[w.phase], f, type: target.type, family };
      const template = Array.from({ length: 7 }, (_, dow) => sessionsFor(dow, ctx));
      const split = prefs.split ? { push: strength("push", ctx), pull: strength("pull", ctx), legs: strength("legs", ctx) } : undefined;
      laid = layoutSeasonWeek({ template, family, phase: w.phase, prefs, blocked, displace, split });
      const minutes = laid.flat().reduce((a, d) => a + (d.planned_duration_min ?? 0), 0);
      if (minutes <= budget || f <= 0.3) break;
      f *= 0.93;
    }

    // Race-adjacent rules applied after layout.
    for (let dow = 0; dow < 7; dow++) {
      const date = addDays(w.weekStart, dow);
      if (date < today || date > end || locked[date] !== undefined) continue;
      const race = raceOnDate.get(date);
      if (race) {
        sessions.push({ workout_date: date, ...raceDay(race.type, race.name), race_id: race.id, phase: w.phase });
        continue;
      }
      let drafts = laid[dow];
      const raceNext = future.find((r) => r.date === addDays(date, 1));
      const race2 = future.find((r) => r.date === addDays(date, 2));
      const race3 = future.find((r) => r.date === addDays(date, 3));
      const racePrev = future.find((r) => r.date === addDays(date, -1));
      if (raceNext && raceNext.priority !== "C") drafts = [shakeout(familyOf(raceNext.type))];
      else if (raceNext && raceNext.priority === "C") drafts = isHard(drafts) ? [] : drafts;
      else if (race2?.priority === "A") drafts = [];
      else if ((race2?.priority === "B" || race3?.priority === "B") && !race3?.priority?.startsWith("A")) {
        const b = race2?.priority === "B" ? race2 : race3!;
        drafts = drafts.filter((d) => !HARD.test(d.title) && d.sport !== "strength").map((d) => (d.purpose ? { ...d, purpose: `${d.purpose} · mini-taper before ${b.name}` } : d));
      }
      else if (racePrev && isHard(drafts)) drafts = [];
      for (const d of drafts) sessions.push({ workout_date: date, ...d, race_id: w.targetId, phase: w.phase });
    }
  }

  // Missed sessions from earlier this week move to later free days when asked to.
  if (prefs.missed === "shift" && opts.missed?.length) {
    const weekStart = startOfWeek(today);
    const weekEnd = addDays(weekStart, 6);
    const taken = new Set([...sessions.map((s) => s.workout_date), ...Object.keys(locked)]);
    const usable = prefs.days.filter((d) => !prefs.restDays.includes(d)).map((d) => addDays(weekStart, d)).filter((d) => d >= today && d <= weekEnd && d <= end && !taken.has(d) && !raceOnDate.has(d));
    const week = weeks.find((w) => w.weekStart === weekStart);
    for (const m of opts.missed.filter((x) => x.workout_date >= weekStart && x.workout_date < today)) {
      const day = usable.shift();
      if (!day) break;
      sessions.push({ ...m, workout_date: day, description: `Moved from ${m.workout_date}. ${m.description}`.trim(), race_id: week?.targetId ?? null, phase: week?.phase ?? "base" });
    }
  }

  sessions.sort((a, b) => (a.workout_date < b.workout_date ? -1 : a.workout_date > b.workout_date ? 1 : 0));
  return { start: today, end, weeks, sessions, roles, offSeason: false, notes };
}

/** The phase a date falls in under the athlete's own blocks, or null outside them. */
export function blockPhaseOn(blocks: SeasonBlock[] | null, date: string): SeasonPhase | null {
  return blocks?.find((b) => startOfWeek(b.from) <= date && date <= addDays(startOfWeek(b.to), 6))?.phase ?? null;
}

/** The season phase on a date, or null outside the plan. */
export function phaseOn(plan: Pick<SeasonPlan, "weeks">, date: string): SeasonWeek | null {
  return plan.weeks.find((w) => date >= w.weekStart && date <= w.weekEnd) ?? null;
}

/** Merges consecutive weeks with the same phase and target, for the timeline strip and the before/after summary. */
export function phaseRuns(weeks: Pick<SeasonWeek, "phase" | "targetId">[]): { phase: SeasonPhase; weeks: number; targetId: string }[] {
  const out: { phase: SeasonPhase; weeks: number; targetId: string }[] = [];
  for (const w of weeks) {
    const l = out[out.length - 1];
    if (l && l.phase === w.phase && l.targetId === w.targetId) l.weeks++;
    else out.push({ phase: w.phase, weeks: 1, targetId: w.targetId });
  }
  return out;
}

/** "Base 2 → Build 5 → Taper 1 → Race week" style summary of a timeline. */
export function timelineText(weeks: Pick<SeasonWeek, "phase" | "targetId">[]): string {
  return phaseRuns(weeks).map((r) => `${SEASON_PHASE_LABEL[r.phase]} ${r.weeks}`).join(" → ");
}

/** Dates holding more than one generated session, ignoring a deliberate brick and two-a-days when allowed. */
export function sameDayDuplicates(sessions: { workout_date: string; title: string }[], twoADays = false): string[] {
  const by = new Map<string, string[]>();
  for (const s of sessions) by.set(s.workout_date, [...(by.get(s.workout_date) ?? []), s.title]);
  return [...by].filter(([, t]) => t.length > 1 && !t.some((x) => x.startsWith("Brick") || x.startsWith("Bike: Long")) && !(twoADays && t.length === 2)).map(([d]) => d).sort();
}

export { weekdayIndex };
