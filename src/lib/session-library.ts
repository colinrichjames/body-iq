import { chooseExercise, MOVEMENTS, movementById, SESSION_MOVES, type PatternKey } from "./exercise-catalog";
import { hyroxSim, hyroxStations, PEAKS, type Draft, type Phase } from "./plan";
import { suggestNext, type HistSession } from "./progression";
import type { SeasonPhase } from "./season";
import type { Block, Exercise, RaceType } from "./types";

/**
 * The session library: what a Push day, a long ride or an open-water swim actually contains, by phase and by the
 * race being trained for. The season plan decides how much; this decides which session. Every session carries a
 * one-line purpose so the reasoning is visible, not just the workout.
 */

export type Effort = "easy" | "right" | "hard";
export const EFFORT_LABEL: Record<Effort, string> = { easy: "Too easy", right: "About right", hard: "Too hard" };
const EFFORT_QUOTE: Record<Effort, string> = { easy: "too easy", right: "about right", hard: "too hard" };

export type Target = { type: RaceType; name: string; family: "run" | "tri" | "hyrox" };

export type LibCtx = {
  phase: SeasonPhase;
  /** The phase as the plan generator sees it (recovery counts as base, maintain as build). */
  libPhase: Phase;
  deload: boolean;
  factor: number;
  target: Target;
  /** Whole weeks from this week to the target race. */
  weeksToTarget: number;
  library: Record<string, string[]>;
  subs: Record<string, string>;
  history: Record<string, HistSession[]>;
  /** How each finished session was rated, by date. */
  efforts: Record<string, Effort>;
};

const r5 = (n: number) => Math.round(n / 5) * 5;

// --- Race wording --------------------------------------------------------------------------------------------------

export function raceShort(t: RaceType): string {
  if (t === "triathlon_140_6") return "Ironman";
  if (t === "triathlon_70_3") return "70.3";
  if (t.startsWith("triathlon")) return "triathlon";
  if (t.startsWith("hyrox")) return "HYROX";
  if (t === "half_marathon") return "half marathon";
  return t === "marathon" ? "marathon" : t.toUpperCase();
}

const phrase = (c: LibCtx) => {
  const r = raceShort(c.target.type);
  switch (c.phase) {
    case "base": return `builds ${r} base`;
    case "build": return `builds ${r} fitness`;
    case "peak": return `sharpens ${r} race fitness`;
    case "taper":
    case "race": return `keeps you fresh for ${r}`;
    case "recovery": return "absorbs the last block";
    default: return "holds fitness between races";
  }
};
const why = (what: string, intent: string, c: LibCtx) => `${what} — ${intent}, ${phrase(c)}`;

// --- Strength --------------------------------------------------------------------------------------------------------

const PATTERN_TITLE: Record<PatternKey, string> = { push: "Strength: Push", pull: "Strength: Pull", legs: "Strength: Legs", full: "Strength: Full Body" };
const SCHEME: Record<Phase, { compound: [number, number]; iso: [number, number]; word: string }> = {
  base: { compound: [4, 12], iso: [3, 12], word: "volume" },
  build: { compound: [4, 8], iso: [3, 10], word: "load" },
  peak: { compound: [4, 5], iso: [2, 8], word: "top-end strength" },
  taper: { compound: [2, 5], iso: [0, 0], word: "sharp and light" },
};

/** How an exercise's load changed and why, in one line: "+5 lb — last time was 'about right' at 60". */
function loadNote(name: string, c: LibCtx, reps: number): { weight?: number; note?: string } {
  const sessions = c.history[name] ?? [];
  const last = sessions.find((s) => s.sets.length);
  const effort = last ? c.efforts[last.date] : undefined;
  const s = suggestNext(name, sessions, reps, { deload: c.deload, effort });
  if (!s) return {};
  const d = Math.round((s.weight - s.from) * 10) / 10;
  const change = d === 0 ? "same weight" : `${d > 0 ? "+" : "-"}${Math.abs(d)} lb`;
  const because = effort && !c.deload ? `last time was '${EFFORT_QUOTE[effort]}' at ${s.from}` : s.reason.replace(/\.$/, "");
  return { weight: s.weight, note: `${change} — ${because}` };
}

export function strengthSession(pattern: PatternKey, c: LibCtx): Draft {
  const sch = SCHEME[c.libPhase];
  const exercises: Exercise[] = [];
  for (const id of SESSION_MOVES[pattern]) {
    const m = movementById(id)!;
    const [sets0, reps] = m.compound ? sch.compound : sch.iso;
    if (!sets0) continue;
    const sets = c.deload ? Math.max(2, sets0 - 1) : sets0;
    const name = chooseExercise(id, c.library, c.subs);
    const { weight, note } = loadNote(name, c, reps);
    exercises.push({ name, sets, reps, ...(weight ? { weight_lb: weight } : {}), ...(note ? { note } : {}) });
  }
  const totalSets = exercises.reduce((n, e) => n + (e.sets ?? 0), 0);
  const label = pattern === "full" ? "Full-body strength" : `${pattern[0].toUpperCase()}${pattern.slice(1)} day`;
  return {
    sport: "strength",
    title: PATTERN_TITLE[pattern],
    description: `Straight sets, ${sch.word}.${c.deload ? " Deload week: one set fewer on every lift." : ""} Strength comes before any cardio.`,
    planned_duration_min: Math.max(25, r5(8 + totalSets * 2.5)),
    structure: { exercises },
    purpose: why(label, sch.word, c),
  };
}

export const isLibraryMovement = (id: string) => MOVEMENTS.some((m) => m.id === id);

// --- Long sessions: ~10% a week in Build, capped ------------------------------------------------------------------

/**
 * Minutes for this week's long ride or run. Build grows the last full-length long session by 10%, Base by 5%, Peak holds
 * near the cap, a deload drops to 70% (and the next week picks up from before it), and a taper follows the plan's
 * volume factor. `prev` is the last non-deload long session; `cap` is the race's peak long session or the share of the
 * weekly hours cap, whichever is lower.
 */
export function longMinutes(kind: "bike" | "run", p: { phase: SeasonPhase; deload: boolean; factor: number; prev: number | null; peak: number; maxHours: number }): { minutes: number; next: number | null } {
  const share = kind === "bike" ? 0.45 : 0.3;
  const cap = Math.max(30, r5(Math.min(p.peak, p.maxHours * 60 * share)));
  const floor = kind === "bike" ? 45 : 30;
  const start = Math.max(floor, r5(cap * 0.4));
  const prev = p.prev ?? start;
  if (p.deload) return { minutes: Math.max(floor, r5(prev * 0.7)), next: p.prev };
  switch (p.phase) {
    case "base": {
      const m = Math.min(r5(cap * 0.6), p.prev ? r5(prev * 1.05) : start);
      return { minutes: Math.max(floor, m), next: Math.max(floor, m) };
    }
    case "build": {
      const m = Math.min(cap, p.prev ? Math.max(prev + 5, r5(prev * 1.1)) : r5(cap * 0.5));
      return { minutes: Math.max(floor, m), next: Math.max(floor, m) };
    }
    case "peak": {
      const m = Math.min(cap, Math.max(prev, r5(prev * 1.05)));
      return { minutes: Math.max(floor, m), next: Math.max(floor, m) };
    }
    case "taper":
    case "race":
      return { minutes: Math.max(floor, r5(cap * p.factor)), next: p.prev };
    default:
      return { minutes: Math.max(floor, r5(prev * Math.min(1, p.factor))), next: p.prev };
  }
}

// --- Endurance -----------------------------------------------------------------------------------------------------

export type Role = "z2" | "quality" | "long";
export type Discipline = "bike" | "run" | "swim";

const block = (name: string, detail: string, minutes: number): Block => ({ name, detail, minutes });
function cardio(sport: Discipline, title: string, minutes: number, mainName: string, detail: string, purpose: string, warmCool = true): Draft {
  const wc = warmCool ? (minutes >= 40 ? 10 : 5) : 0;
  const blocks: Block[] = [];
  if (wc) blocks.push(block("Warm-up", "Easy effort, build gradually.", wc));
  blocks.push(block(mainName, detail, minutes - wc * 2));
  if (wc) blocks.push(block("Cool-down", "Easy effort, then stretch.", wc));
  return { sport, title, description: detail, planned_duration_min: minutes, structure: { blocks }, purpose };
}

const isAlcatraz = (c: LibCtx) => /alcatraz/i.test(c.target.name);

export function bikeSession(role: Role, minutes: number, c: LibCtx): Draft {
  if (role === "long" && (c.phase === "build" || c.phase === "peak") && minutes >= 100) {
    // Build and Peak: the week's quality bike work lives inside the long ride, as race-effort blocks between Zone 2.
    const blocksN = minutes >= 270 ? 3 : 2;
    const work = blocksN * 20 + (blocksN - 1) * 10;
    const rest = minutes - work;
    const first = Math.round(rest * 0.4 / 5) * 5;
    const detail = `Zone 2 to start, then ${blocksN} x 20 min at race effort (sweet spot to Ironman pace) with 10 min easy between, then Zone 2 home. Practice race nutrition every 20-30 min.`;
    return {
      sport: "bike",
      title: "Bike: Long",
      description: detail,
      planned_duration_min: minutes,
      structure: { blocks: [block("Zone 2", "Steady Zone 2, settle in and start fuelling.", first), block("Race-effort blocks", `${blocksN} x 20 min at race effort, 10 min easy between.`, work), block("Zone 2", "Steady Zone 2 to the finish.", rest - first)] },
      purpose: why("Long ride", "Z2 with race-effort blocks, the week's quality bike work", c),
    };
  }
  if (role === "long") return cardio("bike", "Bike: Long", minutes, "Long ride", "Steady Zone 2. Practice race nutrition every 20-30 min.", why("Long ride", "Z2", c), false);
  if (role === "z2") return cardio("bike", "Bike: Easy Zone 2", minutes, "Zone 2 spin", "Steady cadence 85-95 rpm, nose-breathing effort.", why("Easy ride", "Z2 aerobic", c));
  if (isAlcatraz(c) && (c.phase === "build" || c.phase === "peak")) return cardio("bike", "Bike: Hill intervals", minutes, "Hill repeats", "5-6 x 4 min seated climbs at threshold, spin down for 3 min.", why("Hill intervals", "climbing strength for San Francisco's hills", c));
  switch (c.libPhase) {
    case "base": return cardio("bike", "Bike: Zone 2 + cadence", minutes, "Zone 2", "Steady Zone 2 with 3 x 5 min cadence drills (100+ rpm).", why("Z2 with cadence drills", "efficiency", c));
    case "build": return cardio("bike", "Bike: Tempo", minutes, "Tempo", "4 x 8 min at sweet-spot effort with 4 min easy between.", why("Sweet-spot tempo", "raises sustainable power", c));
    case "peak": return cardio("bike", "Bike: Threshold intervals", minutes, "Threshold intervals", "3 x 12 min at race effort with 5 min easy between.", why("Threshold intervals", "race-effort power", c));
    default: return cardio("bike", "Bike: Openers", minutes, "Openers", "Easy spin with 4 x 1 min openers at race effort.", why("Openers", "stays sharp, no fatigue", c));
  }
}

/** HYROX running is never fresh: runs are broken up by a station, so the legs arrive tired. */
export function compromisedRun(minutes: number, c: LibCtx): Draft {
  const reps = Math.max(3, Math.min(6, Math.round(minutes / 10)));
  return {
    sport: "run",
    title: "Run: Compromised (after stations)",
    description: `${reps} x (1 km at race pace, then a station). Hold pace on the run, not the station.`,
    planned_duration_min: minutes,
    structure: { blocks: [block("Warm-up", "10 min easy plus 3 x 20 s strides.", 10), block("Compromised running", `${reps} x (1 km at HYROX run pace + 20 wall balls or 25 m sled push), 60 s walk between rounds.`, Math.max(10, minutes - 15)), block("Cool-down", "Easy jog, then stretch.", 5)] },
    purpose: why("Compromised running", "race-pace legs on tired legs", c),
  };
}

export function runSession(role: Role, minutes: number, c: LibCtx): Draft {
  if (role === "long") return cardio("run", "Run: Long", minutes, "Long run", "Steady Zone 2. Take carbs and sodium every 40-45 min and rehearse race-day fueling.", why("Long run", "Z2", c), false);
  if (role === "z2") return cardio("run", "Run: Easy", minutes, "Easy run", "Conversational pace, relaxed form.", why("Easy run", "Z2 aerobic", c));
  if (c.target.family === "hyrox" && (c.phase === "build" || c.phase === "peak")) return compromisedRun(minutes, c);
  if (isAlcatraz(c) && (c.phase === "build" || c.phase === "peak")) return cardio("run", "Run: Hill repeats", minutes, "Hill repeats", "6-8 x 90 s uphill at 5K effort, jog down for recovery.", why("Hill repeats", "run strength for Alcatraz's steep climbs", c));
  switch (c.libPhase) {
    case "base": return cardio("run", "Run: Easy + strides", minutes, "Main set", "Easy aerobic run at conversational pace (Zone 2), then 4-6 x 20 s strides.", why("Easy run with strides", "form and economy", c));
    case "build": return cardio("run", "Run: Tempo", minutes, "Main set", "20-30 min at threshold effort (comfortably hard) inside the run.", why("Tempo run", "raises lactate threshold", c));
    case "peak": return cardio("run", "Run: Threshold intervals", minutes, "Main set", "4-6 x 1 km at goal race pace with 2 min easy jog between.", why("Race-pace intervals", "race-pace economy", c));
    default: return cardio("run", "Run: Sharpener", minutes, "Main set", "Short and crisp: 4 x 1 min at race pace with full easy recovery.", why("Sharpener", "stays sharp, no fatigue", c));
  }
}

export type SwimRole = "technique" | "threshold" | "ows";
export function swimSession(role: SwimRole, minutes: number, c: LibCtx): Draft {
  if (role === "ows") {
    const cold = isAlcatraz(c) ? " Practice sighting in chop and swimming a crabbed line against current." : "";
    return cardio("swim", "Swim: Open water", minutes, "Open-water swim", `Steady continuous swim, sight every 6-8 strokes, practise the start and turns.${cold} Swim with a buddy or a tow float.`, why("Open-water swim", "sighting and race-day comfort", c), false);
  }
  if (role === "threshold") return cardio("swim", "Swim: Threshold sets", minutes, "Main set", c.libPhase === "peak" ? "4 x 400 m at race pace, sighting every 8 strokes." : "8 x 150 m at threshold with 15 s rest.", why("Threshold swim", "faster pace for longer", c));
  return cardio("swim", "Swim: Technique + endurance", minutes, "Main set", c.libPhase === "taper" ? "Easy 400 m, then 4 x 100 m fast with full rest." : "Drills 4 x 50 m, then 6 x 200 m steady with 20 s rest.", why("Technique and endurance swim", "efficiency in the water", c));
}

export function brickRun(minutes: number, c: LibCtx): Draft {
  return cardio("run", "Brick run (off the bike)", minutes, "Brick run", "Start easy for 5 min, then settle to race effort.", why("Brick run", "legs that run after riding", c), false);
}

export function hyroxSession(long: boolean, c: LibCtx): Draft {
  const ctx = { phase: c.libPhase, f: c.factor, type: c.target.type, family: c.target.family };
  const sim = long && (c.phase === "build" || c.phase === "peak");
  const d = sim ? hyroxSim(ctx) : hyroxStations(ctx);
  return { ...d, purpose: why(sim ? "HYROX simulation" : "Station work", sim ? "run-plus-station race rehearsal" : "technique under fatigue", c) };
}

/** Brick run minutes: the race's brick length scaled by the plan's volume factor. Zero for races that have none. */
export const brickMinutes = (type: RaceType, factor: number) => (PEAKS[type].brickRun > 0 ? Math.max(10, r5(PEAKS[type].brickRun * factor)) : 0);
