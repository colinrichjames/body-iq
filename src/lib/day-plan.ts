import { addDays, weekdayIndex } from "./dates";

/** Where I work each day, a timed timeline for a day, conflicts, and "move it to a work-from-home day" suggestions. Pure helpers. */

export type WorkMode = "wfh" | "office" | "off" | "travel";
export const WORK_MODES: WorkMode[] = ["wfh", "office", "off", "travel"];
export const MODE_LABEL: Record<WorkMode, string> = { wfh: "Work from home", office: "Office", off: "Off", travel: "Travel" };
export const MODE_SHORT: Record<WorkMode, string> = { wfh: "WFH", office: "Office", off: "Off", travel: "Travel" };
export const isMode = (v: unknown): v is WorkMode => WORK_MODES.includes(v as WorkMode);

/** Times are "HH:MM". Start and end are null on days off. */
export type WorkDay = { mode: WorkMode; start: string | null; end: string | null; commute: number };
/** Default week, Monday = 0. */
export type WorkPattern = Partial<Record<number, WorkDay>>;

// --- Times ---------------------------------------------------------------------------------------------------------------

export const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
/** Minutes after midnight from "HH:MM" or "HH:MM:SS". */
export const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number): string => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function timeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export const rangeLabel = (a: number, b: number) => `${timeLabel(a)} to ${timeLabel(b)}`;

// --- Work days -----------------------------------------------------------------------------------------------------------

export function defaultWorkDay(mode: WorkMode): WorkDay {
  if (mode === "off") return { mode, start: null, end: null, commute: 0 };
  return { mode, start: "09:00", end: "17:30", commute: mode === "office" ? 30 : 0 };
}

export function sanitizeWorkDay(raw: unknown): WorkDay | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!isMode(o.mode)) return null;
  const c = Number(o.commute ?? o.commute_min ?? 0);
  const off = o.mode === "off";
  const start = o.start ?? o.work_start;
  const end = o.end ?? o.work_end;
  return {
    mode: o.mode,
    start: !off && isTime(start) ? String(start).slice(0, 5) : off ? null : "09:00",
    end: !off && isTime(end) ? String(end).slice(0, 5) : off ? null : "17:30",
    commute: Number.isFinite(c) ? Math.min(240, Math.max(0, Math.round(c))) : 0,
  };
}

export function sanitizePattern(raw: unknown): WorkPattern {
  const out: WorkPattern = {};
  if (!raw || typeof raw !== "object") return out;
  for (let i = 0; i < 7; i++) {
    const d = sanitizeWorkDay((raw as Record<string, unknown>)[String(i)]);
    if (d) out[i] = d;
  }
  return out;
}

/** What applies on a date: that day's own setting, else the default for its weekday, else nothing set. */
export function workFor(date: string, pattern: WorkPattern, overrides: Record<string, WorkDay | undefined>): { work: WorkDay | null; source: "day" | "default" | "none" } {
  const o = overrides[date];
  if (o) return { work: o, source: "day" };
  const p = pattern[weekdayIndex(date)];
  return p ? { work: p, source: "default" } : { work: null, source: "none" };
}

// --- Timeline ------------------------------------------------------------------------------------------------------------

export type TLWorkout = { id: string; title: string; sport: string; status: string; minutes: number | null; start_time: string | null; slot: "am" | "pm" | null };
export type Block = { kind: "work" | "commute" | "workout" | "meal"; start: number; end: number; label: string; id?: string; status?: string; sport?: string };
export type Conflict = { text: string; ids: string[] };

export const LATE = 21 * 60;
const DEFAULT_MIN = 60;
const dur = (w: Pick<TLWorkout, "minutes">) => w.minutes && w.minutes > 0 ? w.minutes : DEFAULT_MIN;

/** Work and commute as blocks. Commute sits before the start and after the end; none on WFH, off or travel. */
export function workBlocks(work: WorkDay | null): Block[] {
  if (!work || work.mode === "off" || !work.start || !work.end) return [];
  const s = toMin(work.start);
  const e = toMin(work.end);
  if (e <= s) return [];
  const out: Block[] = [];
  if (work.mode === "office" && work.commute > 0) out.push({ kind: "commute", start: s - work.commute, end: s, label: "Commute" });
  out.push({ kind: "work", start: s, end: e, label: work.mode === "wfh" ? "Work (home)" : work.mode === "travel" ? "Work (travel)" : "Work (office)" });
  if (work.mode === "office" && work.commute > 0) out.push({ kind: "commute", start: e, end: e + work.commute, label: "Commute" });
  return out;
}

const MEAL_AT: Record<string, number> = { breakfast: 7 * 60 + 30, lunch: 12 * 60 + 30, dinner: 18 * 60 + 30, snack: 15 * 60 + 30 };

export type TimelineInput = { work: WorkDay | null; workouts: TLWorkout[]; meals?: { meal: string; calories: number }[] };
export type Timeline = { blocks: Block[]; unscheduled: TLWorkout[]; conflicts: Conflict[] };

/** One day in time order. Sessions without a start time are listed separately (nothing is guessed onto the clock). */
export function buildTimeline(input: TimelineInput): Timeline {
  const live = input.workouts.filter((w) => w.status !== "skipped");
  const blocks: Block[] = workBlocks(input.work);
  const unscheduled: TLWorkout[] = [];
  for (const w of live) {
    if (!w.start_time) {
      unscheduled.push(w);
      continue;
    }
    const s = toMin(w.start_time);
    blocks.push({ kind: "workout", start: s, end: s + dur(w), label: w.title, id: w.id, status: w.status, sport: w.sport });
  }
  for (const m of input.meals ?? []) if (MEAL_AT[m.meal] !== undefined) blocks.push({ kind: "meal", start: MEAL_AT[m.meal], end: MEAL_AT[m.meal] + 30, label: `${m.meal[0].toUpperCase()}${m.meal.slice(1)}: ${Math.round(m.calories).toLocaleString("en-US")} cal logged` });
  blocks.sort((a, b) => a.start - b.start || a.end - b.end);

  const conflicts: Conflict[] = [];
  const busy = blocks.filter((b) => b.kind !== "meal");
  const sessions = busy.filter((b) => b.kind === "workout");
  for (const s of sessions) {
    for (const o of busy) {
      if (o === s || (o.kind === "workout" && o.start < s.start) || (o.kind === "workout" && o.start === s.start && o.id! < s.id!)) continue;
      if (s.start < o.end && o.start < s.end) {
        const what = o.kind === "workout" ? o.label : o.kind === "work" ? `work (${rangeLabel(o.start, o.end)})` : "your commute";
        conflicts.push({ text: `${s.label} (${rangeLabel(s.start, s.end)}) overlaps ${what}.`, ids: [s.id!, ...(o.id ? [o.id] : [])] });
      }
    }
    if (s.end > LATE) conflicts.push({ text: `${s.label} would end at ${timeLabel(s.end)}. That's late.`, ids: [s.id!] });
  }
  return { blocks, unscheduled, conflicts };
}

/** First start time (15-minute steps) where a session fits between everything already on the day, with a 10-minute gap. Null if nothing fits before 9 PM. */
export function suggestStart(opts: { minutes: number | null; work: WorkDay | null; workouts: TLWorkout[]; slot?: "am" | "pm" | null }): number | null {
  const need = opts.minutes && opts.minutes > 0 ? opts.minutes : DEFAULT_MIN;
  const taken = [...workBlocks(opts.work), ...opts.workouts.filter((w) => w.start_time && w.status !== "skipped").map((w): Block => ({ kind: "workout", start: toMin(w.start_time!), end: toMin(w.start_time!) + dur(w), label: w.title }))];
  const afterWork = taken.filter((b) => b.kind === "work" || b.kind === "commute").reduce((m, b) => Math.max(m, b.end), 0);
  const from = opts.slot === "am" ? 6 * 60 : opts.slot === "pm" ? Math.max(afterWork + 15, 16 * 60) : opts.work && opts.work.mode !== "off" ? 6 * 60 : 8 * 60;
  for (let t = Math.ceil(from / 15) * 15; t + need <= LATE; t += 15) {
    if (!taken.some((b) => t < b.end + 10 && b.start - 10 < t + need)) return t;
  }
  return null;
}

// --- Flags and suggestions ---------------------------------------------------------------------------------------------

const isLong = (w: { sport: string; minutes: number | null }) => (w.minutes ?? 0) >= (w.sport === "run" ? 90 : 120) && ["bike", "run", "brick", "hyrox", "swim"].includes(w.sport);
const busyMode = (w: WorkDay | null) => w?.mode === "office" || w?.mode === "travel";
const freeMode = (w: WorkDay | null) => w?.mode === "wfh" || w?.mode === "off";

export type DayRules = { poolDays: number[] | null; noCardio: number[] };

/** Plain-language flags for one day: a long session on an office day, clashes, late finishes, and breaks of your own plan rules. */
export function dayFlags(date: string, work: WorkDay | null, workouts: TLWorkout[], rules: DayRules): string[] {
  const live = workouts.filter((w) => w.status !== "skipped");
  const out: string[] = [];
  for (const w of live) {
    if (busyMode(work) && isLong(w)) out.push(`${w.title} is a long session on a ${work!.mode === "office" ? "office" : "travel"} day.`);
    if (w.sport === "swim" && rules.poolDays && !rules.poolDays.includes(weekdayIndex(date))) out.push(`${w.title} is on a day you can't get to the pool.`);
    if (rules.noCardio.includes(weekdayIndex(date)) && ["bike", "run", "swim", "brick"].includes(w.sport)) out.push(`${w.title} is on a no-cardio day.`);
  }
  out.push(...buildTimeline({ work, workouts: live }).conflicts.map((c) => c.text));
  return [...new Set(out)];
}

export type SugWorkout = TLWorkout & { date: string };
export type Suggestion = { key: string; workoutId: string; toDate: string; text: string; reason: string };

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const dowName = (date: string) => DOW[weekdayIndex(date)];

/**
 * "Move Sat's long ride to Thu (WFH)?": a planned long session on an office or travel day, and a work-from-home or off day
 * in the same week that has no long session and room for it. Suggestions only. Past days, completed sessions and
 * dismissed suggestions are never offered, and a swim only goes where you can swim.
 */
export function suggestMoves(opts: { days: string[]; today: string; workouts: SugWorkout[]; work: Record<string, WorkDay | null>; rules: DayRules; dismissed: string[] }): Suggestion[] {
  const out: Suggestion[] = [];
  const planned = opts.workouts.filter((w) => w.status === "planned");
  for (const w of planned) {
    if (w.date < opts.today || !opts.days.includes(w.date) || !busyMode(opts.work[w.date] ?? null) || !isLong(w)) continue;
    const cands = opts.days
      .filter((d) => d !== w.date && d >= opts.today && freeMode(opts.work[d] ?? null))
      .filter((d) => !opts.workouts.some((o) => o.date === d && o.status !== "skipped" && isLong(o)))
      .filter((d) => opts.workouts.filter((o) => o.date === d && o.status !== "skipped").reduce((n, o) => n + (o.minutes ?? DEFAULT_MIN), 0) + (w.minutes ?? DEFAULT_MIN) <= 300)
      .filter((d) => (w.sport !== "swim" || !opts.rules.poolDays || opts.rules.poolDays.includes(weekdayIndex(d))) && (!opts.rules.noCardio.includes(weekdayIndex(d)) || w.sport === "strength"))
      .sort((a, b) => Math.abs(opts.days.indexOf(a) - opts.days.indexOf(w.date)) - Math.abs(opts.days.indexOf(b) - opts.days.indexOf(w.date)) || (a < b ? -1 : 1));
    const to = cands.find((d) => !opts.dismissed.includes(`${w.id}:${d}`));
    if (!to) continue;
    const m = opts.work[to]!.mode;
    out.push({ key: `${w.id}:${to}`, workoutId: w.id, toDate: to, text: `Move ${w.title} to ${dowName(to)} (${MODE_SHORT[m]})?`, reason: `It's a long session and ${dowName(w.date)} is a ${opts.work[w.date]!.mode === "travel" ? "travel" : "office"} day.` });
  }
  return out;
}

/** Free days with little planned: a nudge toward a longer or two-a-day session. Information only. */
export function freeDayTips(opts: { days: string[]; today: string; workouts: SugWorkout[]; work: Record<string, WorkDay | null> }): string[] {
  return opts.days
    .filter((d) => d >= opts.today && freeMode(opts.work[d] ?? null))
    .filter((d) => opts.workouts.filter((w) => w.date === d && w.status !== "skipped").reduce((n, w) => n + (w.minutes ?? DEFAULT_MIN), 0) < 75)
    .map((d) => `${dowName(d)} is ${MODE_SHORT[opts.work[d]!.mode]} with little planned: room for a longer or a second session.`);
}

// --- Week ---------------------------------------------------------------------------------------------------------------

export type WeekWorkout = { sport: string; status: string; planned_duration_min: number | null; actual_duration_min: number | null; planned_distance_km: number | null; actual_distance_km: number | null };

export type WeekTotals = {
  sessions: number;
  done: number;
  plannedMin: number;
  doneMin: number;
  completionPct: number;
  bySport: Record<"swim" | "bike" | "run", { min: number; km: number }>;
  strength: number;
  longestRideMin: number;
  longestRunMin: number;
};

/** Planned time uses what was done once a session is complete. Skipped sessions don't count. */
export function weekTotals(workouts: WeekWorkout[]): WeekTotals {
  const live = workouts.filter((w) => w.status !== "skipped");
  const min = (w: WeekWorkout) => (w.status === "completed" ? w.actual_duration_min ?? w.planned_duration_min : w.planned_duration_min) ?? 0;
  const km = (w: WeekWorkout) => (w.status === "completed" ? w.actual_distance_km ?? w.planned_distance_km : w.planned_distance_km) ?? 0;
  const by = { swim: { min: 0, km: 0 }, bike: { min: 0, km: 0 }, run: { min: 0, km: 0 } };
  let longestRideMin = 0;
  let longestRunMin = 0;
  for (const w of live) {
    if (w.sport === "swim" || w.sport === "bike" || w.sport === "run") {
      by[w.sport].min += min(w);
      by[w.sport].km += km(w);
    }
    if (w.sport === "bike") longestRideMin = Math.max(longestRideMin, min(w));
    if (w.sport === "run") longestRunMin = Math.max(longestRunMin, min(w));
  }
  const done = live.filter((w) => w.status === "completed");
  return {
    sessions: live.length,
    done: done.length,
    plannedMin: live.reduce((n, w) => n + min(w), 0),
    doneMin: done.reduce((n, w) => n + min(w), 0),
    completionPct: live.length ? Math.round((done.length / live.length) * 100) : 0,
    bySport: by,
    strength: live.filter((w) => w.sport === "strength").length,
    longestRideMin,
    longestRunMin,
  };
}

export const weekDays = (anyDay: string, startOfWeek: (iso: string) => string): string[] => {
  const s = startOfWeek(anyDay);
  return Array.from({ length: 7 }, (_, i) => addDays(s, i));
};

export const hoursText = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, "0")}m`;
