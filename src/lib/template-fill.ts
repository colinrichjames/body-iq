import { PEAKS, type Draft } from "./plan";
import { SLOT_LABEL, usableHalf, type Half, type Slot, type WeekTemplate } from "./week-template";
import { bikeSession, brickMinutes, brickRun, hyroxSession, longMinutes, runSession, strengthSession, swimSession, type LibCtx, type Role, type SwimRole } from "./session-library";
import type { Exercise } from "./types";

/**
 * Fills a weekly template to the season plan's targets for one week. The plan owns the phase, the volume and the
 * deload and taper weeks; this decides which session goes in each slot and how long it is. Nothing is ever placed in
 * a blackout, and a week the template can't hold says so (a note) instead of overloading a day.
 */

export type Discipline = "strength" | "bike" | "run" | "swim" | "hyrox";
export const PIN_DISCIPLINES: Discipline[] = ["strength", "bike", "run", "swim", "hyrox"];
export type PinnedSession = { title: string; minutes?: number; exercises?: Exercise[]; detail?: string };
/** The athlete's own plan for one discipline ("My strength plan"). Sessions rotate through the slots of that discipline. */
export type PinnedPlan = { name: string; sessions: PinnedSession[] };
export type Pins = Partial<Record<Discipline, PinnedPlan>>;

/** Carried from week to week while a season is generated: the last full long sessions and where each pinned plan is up to. */
export type FillState = { longBike: number | null; longRun: number | null; pin: Partial<Record<Discipline, number>> };
export const newFillState = (): FillState => ({ longBike: null, longRun: null, pin: {} });

export type FillNote =
  | { kind: "capacity"; wantMin: number; holdMin: number }
  | { kind: "unplaced"; slot: string; dow: number; why?: string }
  | { kind: "scaled"; discipline: Discipline; name: string; scale: number; reason: string }
  | { kind: "limit"; maxHours: number };

/** Rules from the athlete's season setup that sit on top of the template. */
export type FillRules = { noCardio: number[]; swimDays: number[] | null; afterWork: boolean };

const ENDURANCE_KINDS = ["bike", "run", "swim", "brick", "hyrox"];

/** Shortens a strength session to fit a time: accessory sets down to two, then the last accessory goes, until it fits. */
export function trimStrength(d: Draft, maxMin: number): Draft {
  const ex = d.structure?.exercises;
  if (!ex?.length) return d;
  const est = (list: Exercise[]) => Math.max(25, r5(8 + list.reduce((n, e) => n + (e.sets ?? 0), 0) * 2.5));
  let list = ex.map((e) => ({ ...e }));
  const limit = Math.max(25, maxMin);
  for (const e of list.slice().reverse()) {
    if (est(list) <= limit) break;
    if ((e.sets ?? 0) > 2) e.sets = 2;
  }
  while (est(list) > limit && list.length > 2) list = list.slice(0, -1);
  if (est(list) > limit) list = list.map((e) => ({ ...e, sets: Math.max(2, (e.sets ?? 3) - 1) }));
  return { ...d, structure: { ...d.structure, exercises: list }, planned_duration_min: est(list) };
}

export type FillResult = { days: Draft[][]; notes: FillNote[]; wantMin: number; holdMin: number };

const r5 = (n: number) => Math.round(n / 5) * 5;
const strengthKinds = ["push", "pull", "legs", "full"] as const;
const disciplineOf = (kind: Slot["kind"]): Discipline | null => (kind === "bike" || kind === "run" || kind === "swim" || kind === "hyrox" ? kind : (strengthKinds as readonly string[]).includes(kind) ? "strength" : kind === "brick" ? "bike" : null);

type Placed = { dow: number; half: Half; slot: Slot };

/** The weekly minutes the plan wants for this week: the default week at the plan's volume factor, capped by max hours. */
export function weekWantMinutes(c: LibCtx, maxHours: number): number {
  const p = PEAKS[c.target.type];
  const f = c.factor;
  const m = (peak: number, floor = 20) => Math.max(floor, r5(peak * f));
  let total: number;
  if (c.target.family === "tri") total = 45 + m(p.swim) + m(50) + m(Math.max(60, p.longBike * 0.5)) + m(p.longBike, 45) + (p.brickRun ? m(p.brickRun, 10) : 0) + m(p.longRun, 30);
  else if (c.target.family === "hyrox") total = 45 + m(45) + 50 + 100 + m(45) + m(80, 30);
  else total = 45 + m(50) + m(60) + 100 + m(40) + m(p.longRun, 30);
  return Math.min(total, maxHours * 60);
}

type Other = { placed: Placed; draft: Draft; base: number; min: number; cap: number };

export function fillTemplateWeek(opts: {
  template: WeekTemplate;
  c: LibCtx;
  /** Weekdays that can't take a session: past days, race days, days holding the athlete's own sessions, rest days. */
  blocked: number[];
  maxHours: number;
  /** Minutes already used this week by sessions the athlete made themselves. */
  lockedMinutes?: number;
  pins?: Pins;
  state: FillState;
  /** The plan's own deload or taper scaling for pinned plans, with the reason shown in the preview. */
  pinScale?: { scale: number; reason: string };
  rules?: FillRules;
}): FillResult {
  const { template, c, state } = opts;
  const pins = opts.pins ?? {};
  const notes: FillNote[] = [];
  const peak = PEAKS[c.target.type];

  // 1. Which slots can be used. A slot in a blackout moves to the day's other half if that is free, else it is dropped.
  const placed: Placed[] = [];
  for (let dow = 0; dow < 7; dow++) {
    if (opts.blocked.includes(dow)) continue;
    for (const half of ["am", "pm"] as Half[]) {
      const slot = template.days[dow][half];
      if (!slot) continue;
      const rules = opts.rules;
      if (rules && ENDURANCE_KINDS.includes(slot.kind) && rules.noCardio.includes(dow)) {
        notes.push({ kind: "unplaced", slot: `${half.toUpperCase()} ${slot.label || SLOT_LABEL[slot.kind]}`, dow, why: "no cardio on a recovery day" });
        continue;
      }
      if (rules?.swimDays && slot.kind === "swim" && !rules.swimDays.includes(dow)) {
        notes.push({ kind: "unplaced", slot: `${half.toUpperCase()} ${slot.label || SLOT_LABEL[slot.kind]}`, dow, why: "not a pool day" });
        continue;
      }
      const use = usableHalf(template, dow, half);
      if (!use) {
        notes.push({ kind: "unplaced", slot: `${half.toUpperCase()} ${slot.label || SLOT_LABEL[slot.kind]}`, dow });
        continue;
      }
      placed.push({ dow, half: use, slot });
    }
  }
  placed.sort((a, b) => a.dow - b.dow || (a.half < b.half ? -1 : 1));
  // Legs sit out the taper and race week.
  // Legs sit out the taper and race week; with a season setup, so does all strength in race week.
  const live = placed.filter((p) => !(p.slot.kind === "legs" && (c.phase === "taper" || c.phase === "race")) && !(opts.rules && c.phase === "race" && (strengthKinds as readonly string[]).includes(p.slot.kind)));

  const fixed: { placed: Placed; draft: Draft }[] = [];
  const others: Other[] = [];
  const f = c.factor;
  const m = (peakMin: number, floor = 20) => Math.max(floor, r5(peakMin * f));

  // Pinned plan sessions replace the generated ones for that discipline, scaled for deload and taper weeks.
  const pinned = (p: Placed): Draft | null => {
    const d = disciplineOf(p.slot.kind);
    const pin = d ? pins[d] : undefined;
    if (!d || !pin?.sessions.length) return null;
    const i = state.pin[d] ?? 0;
    state.pin[d] = i + 1;
    const s = pin.sessions[i % pin.sessions.length];
    const scale = opts.pinScale?.scale ?? 1;
    if (scale < 1) notes.push({ kind: "scaled", discipline: d, name: pin.name, scale, reason: opts.pinScale!.reason });
    const sport = d === "strength" ? "strength" : d;
    const exercises = s.exercises?.map((e) => ({ ...e, sets: e.sets ? Math.max(1, Math.round(e.sets * scale)) : e.sets }));
    const minutes = s.minutes ? Math.max(15, r5(s.minutes * scale)) : exercises ? Math.max(25, r5(8 + exercises.reduce((n, e) => n + (e.sets ?? 1), 0) * 2.5)) : null;
    return {
      sport,
      title: s.title,
      description: s.detail ?? (exercises ? "Your own session." : ""),
      planned_duration_min: minutes,
      structure: exercises ? { exercises } : minutes ? { blocks: [{ name: "Session", detail: s.detail ?? s.title, minutes }] } : null,
      purpose: `From "${pin.name}"${scale < 1 ? ` — ${opts.pinScale!.reason}, volume x${scale.toFixed(2).replace(/0$/, "")}` : ""}`,
    };
  };

  // Roles for the week's cardio slots: a flagged long session, then one quality session, the rest easy.
  const bikes = live.filter((p) => p.slot.kind === "bike" && !p.slot.long && !p.slot.easy);
  const runs = live.filter((p) => p.slot.kind === "run" && !p.slot.long && !p.slot.easy);
  const swims = live.filter((p) => p.slot.kind === "swim");
  const quality = (list: Placed[], p: Placed) => list[0] === p;
  const owsSlot = c.target.family === "tri" && c.weeksToTarget <= 6 ? swims[swims.length - 1] : undefined;

  let nextLongBike = state.longBike;
  let nextLongRun = state.longRun;
  let wantsBrick = false;

  for (const p of live) {
    const kind = p.slot.kind;
    const pin = pinned(p);
    if (pin) {
      fixed.push({ placed: p, draft: pin });
      if (kind === "bike" && p.slot.long) wantsBrick = false;
      continue;
    }
    if ((strengthKinds as readonly string[]).includes(kind)) {
      let g = strengthSession(kind as "push" | "pull" | "legs" | "full", c);
      if (opts.rules) {
        // Build and Peak are maintenance loads in 30-40 minutes, nothing to failure; the taper is lighter still.
        if (c.phase === "build" || c.phase === "peak" || c.phase === "recovery") g = { ...trimStrength(g, 40), description: `${g.description} Stop one or two reps short of failure.` };
        else if (c.phase === "taper") g = { ...trimStrength(g, 30), description: `${g.description} Light: stop well short of failure.` };
      }
      fixed.push({ placed: p, draft: g });
    } else if (kind === "bike" && p.slot.long) {
      const l = longMinutes("bike", { phase: c.phase, deload: c.deload, factor: f, prev: nextLongBike, peak: peak.longBike, maxHours: opts.maxHours });
      nextLongBike = l.next;
      fixed.push({ placed: p, draft: bikeSession("long", l.minutes, c) });
      wantsBrick = peak.brickRun > 0 && (c.phase === "build" || c.phase === "peak") && !c.deload;
    } else if (kind === "run" && p.slot.long) {
      const l = longMinutes("run", { phase: c.phase, deload: c.deload, factor: f, prev: nextLongRun, peak: peak.longRun, maxHours: opts.maxHours });
      nextLongRun = l.next;
      fixed.push({ placed: p, draft: runSession("long", l.minutes, c) });
    } else if (kind === "hyrox") {
      fixed.push({ placed: p, draft: hyroxSession(!!p.slot.long, c) });
    } else if (kind === "brick") {
      const build = c.phase === "build" || c.phase === "peak";
      const bike = bikeSession("z2", m(Math.max(60, peak.longBike * 0.4), 40), c);
      fixed.push({ placed: p, draft: build && peak.brickRun > 0 ? { ...bike, title: "Bike: Easy Zone 2", description: `${bike.description} Go straight into the brick run.`, purpose: bike.purpose?.replace("Easy ride", "Brick ride") } : bike });
      if (build && peak.brickRun > 0) wantsBrick = true;
    } else if (kind === "bike") {
      const role: Role = quality(bikes, p) && !p.slot.easy && c.phase !== "recovery" ? "quality" : "z2";
      const base = role === "quality" ? m(Math.max(60, peak.longBike * 0.5)) : m(60);
      others.push({ placed: p, draft: bikeSession(role, base, c), base, min: 30, cap: role === "quality" ? 90 : 120 });
    } else if (kind === "run") {
      const role: Role = quality(runs, p) && !p.slot.easy && c.phase !== "recovery" ? "quality" : "z2";
      const base = role === "quality" ? m(50) : m(40);
      others.push({ placed: p, draft: runSession(role, base, c), base, min: 20, cap: 75 });
    } else if (kind === "swim") {
      const role: SwimRole = p === owsSlot ? "ows" : swims.indexOf(p) >= 1 && (c.phase === "build" || c.phase === "peak") ? "threshold" : "technique";
      const base = m(peak.swim || 45, 25);
      others.push({ placed: p, draft: swimSession(role, base, c), base, min: 25, cap: Math.max(45, peak.swim || 45) });
    } else if (kind === "custom") {
      fixed.push({ placed: p, draft: { sport: "other", title: `Custom: ${p.slot.label || "Your session"}`, description: "Your own session. Add the details when you do it.", planned_duration_min: null, structure: null, purpose: "Your own slot — the plan leaves it to you" } });
    }
  }

  // 2. Brick run goes straight after the long ride (or a brick slot), same slot.
  const days: Draft[][] = Array.from({ length: 7 }, () => []);
  const bikeFix = fixed.find((x) => (x.placed.slot.kind === "bike" && x.placed.slot.long) || x.placed.slot.kind === "brick");
  const brickDraft = wantsBrick && bikeFix ? brickRun(brickMinutes(c.target.type, f), c) : null;

  // 3. Volume: fixed sessions are as built; the rest share what the plan wants this week, within each session's own limits.
  const fixedMin = fixed.reduce((n, x) => n + (x.draft.planned_duration_min ?? 0), 0) + (brickDraft?.planned_duration_min ?? 0);
  const rawWant = weekWantMinutes(c, 1e6);
  const budget = opts.maxHours * 60 - (opts.lockedMinutes ?? 0);
  const wantMin = Math.min(rawWant, budget);
  const baseSum = others.reduce((n, o) => n + o.base, 0);
  // The plan's weekly want includes one default strength session. A template with more gym days than that must not squeeze
  // the endurance sessions down to their minimums, so endurance gets its own share of the want, and only the weekly cap limits the total.
  const enduranceWant = Math.max(0, rawWant - 45);
  const fixedStrength = fixed.filter((x) => x.draft.sport === "strength").reduce((n, x) => n + (x.draft.planned_duration_min ?? 0), 0);
  const room = Math.max(0, opts.rules ? Math.min(budget - fixedMin, Math.max(wantMin - fixedMin, enduranceWant - (fixedMin - fixedStrength))) : wantMin - fixedMin);
  const s = baseSum > 0 ? room / baseSum : 1;
  for (const o of others) {
    const minutes = Math.max(o.min, Math.min(o.cap, r5(o.base * s)));
    o.draft = { ...o.draft, planned_duration_min: minutes, structure: rescale(o.draft, minutes) };
  }
  const holdMin = fixedMin + others.reduce((n, o) => n + o.cap, 0);
  if (rawWant > budget + 1) notes.push({ kind: "limit", maxHours: opts.maxHours });
  if (wantMin > holdMin * 1.05) notes.push({ kind: "capacity", wantMin, holdMin });

  for (const x of [...fixed, ...others.map((o) => ({ placed: o.placed, draft: o.draft }))]) {
    days[x.placed.dow].push({ ...x.draft, slot: x.placed.half });
    if (brickDraft && x === bikeFix) days[x.placed.dow].push({ ...brickDraft, slot: x.placed.half });
  }
  for (const d of days) d.sort((a, b) => (a.slot === b.slot ? 0 : a.slot === "am" ? -1 : 1));
  if (opts.rules?.afterWork) {
    // Weekday stacks are all after work. The pool slot is the evening (swim ends 20:00), so no gym session is ever placed after a
    // swim: on a swim day the gym goes first, in the after-work slot before it, at full length.
    for (let dow = 0; dow < 5; dow++) {
      const d = days[dow];
      if (d.length < 2) {
        if (d[0]?.sport === "swim") d[0] = { ...d[0], description: `${d[0].description} Evans Pool lap swim 6:30-8:00 PM (Ballard is the backup).`.trim() };
        continue;
      }
      d.sort((a, b) => Number(a.sport === "swim") - Number(b.sport === "swim"));
      const last = d.length - 1;
      if (d[last].sport === "swim") {
        d[last] = { ...d[last], description: `${d[last].description} Evans Pool lap swim 6:30-8:00 PM (Ballard is the backup).`.trim() };
        for (let i = 0; i < last; i++) if (d[i].sport === "strength") d[i] = { ...d[i], purpose: `${d[i].purpose} · before the swim` };
      }
      d.forEach((x, i) => (d[i] = { ...x, slot: i === 0 ? "am" : "pm" }));
    }
    for (const dow of [5, 6]) for (let i = 0; i < days[dow].length; i++) if (days[dow][i].sport === "swim") days[dow][i] = { ...days[dow][i], description: `${days[dow][i].description} Evans Pool, weekend long-swim slot${dow === 6 ? ", before the long run" : ""}.`.trim() };
  }

  state.longBike = nextLongBike;
  state.longRun = nextLongRun;
  return { days, notes, wantMin, holdMin };
}

/** Rewrites the minutes in a cardio session's blocks when its length changes: warm-up and cool-down stay, the main set flexes. */
function rescale(d: Draft, minutes: number): Draft["structure"] {
  const blocks = d.structure?.blocks;
  if (!blocks?.length) return d.structure;
  const fixedBlocks = blocks.filter((b) => b.name === "Warm-up" || b.name === "Cool-down").reduce((n, b) => n + (b.minutes ?? 0), 0);
  return { ...d.structure, blocks: blocks.map((b) => (b.name === "Warm-up" || b.name === "Cool-down" ? b : { ...b, minutes: Math.max(5, minutes - fixedBlocks) })) };
}
