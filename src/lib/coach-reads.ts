import { addDays, diffDays, formatDay } from "./dates";
import type { Reply, LiftSession } from "./coach-chat";
import { PEAKS } from "./plan";
import type { Race, Workout } from "./types";

/**
 * Reply builders for the conversational reads: the season plan, the week ahead, protein left, what to eat after a
 * session, race readiness, long-run length, a stalled lift and pain. Pure functions over numbers passed in. Where the
 * logged data is too thin to judge they say so and name what to log, and they never invent a figure.
 */

export type Sess = Pick<Workout, "id" | "title" | "sport" | "status" | "workout_date" | "planned_duration_min" | "actual_duration_min" | "planned_distance_km" | "structure" | "distance_unit">;

const mins = (w: Sess) => (w.status === "completed" ? (w.actual_duration_min ?? w.planned_duration_min) : (w.planned_duration_min ?? w.actual_duration_min));
const statusWord = (s: string) => (s === "completed" ? "done" : s === "in_progress" ? "in progress" : s === "skipped" ? "skipped" : "planned");

/** "Back Squat 4 x 5 at 132 lb, Barbell Row 3 x 8", or "8 km, 45 min", for one session. Empty when it has neither. */
export function sessionDetail(w: Sess): string {
  const ex = (w.structure?.exercises ?? []).slice(0, 4);
  if (ex.length) {
    const more = (w.structure?.exercises?.length ?? 0) - ex.length;
    return ex.map((e) => `${e.name}${e.sets && e.reps ? ` ${e.sets} x ${e.reps}` : e.seconds ? ` ${e.seconds}s` : ""}${e.weight_lb ? ` at ${Math.round(e.weight_lb * 10) / 10} lb` : ""}`).join(", ") + (more > 0 ? ` and ${more} more` : "");
  }
  const km = w.planned_distance_km !== null && w.planned_distance_km !== undefined ? Number(w.planned_distance_km) : null;
  const dist = km ? (w.distance_unit === "km" ? `${Math.round(km * 10) / 10} km` : `${Math.round((km / 1.609344) * 10) / 10} mi`) : null;
  return [dist, mins(w) ? `${mins(w)} min` : null].filter(Boolean).join(", ");
}

export const dayLine = (w: Sess, withDay = false) => `${withDay ? `${formatDay(w.workout_date, { weekday: true })}: ` : ""}${w.title}${mins(w) ? `, ${mins(w)} min` : ""} (${statusWord(w.status)})`;

// ---- the season plan -----------------------------------------------------------------------------------------

export type PlanInput = {
  today: string;
  /** Today's single season phase, e.g. { label: "Build", week: 5, totalWeeks: 12 }. Null with no season plan. */
  phase: {
    label: string;
    week: number;
    totalWeeks: number;
    blurb: string;
  } | null;
  weekSessions: Sess[];
  race: { name: string; date: string; role: string; taper: string } | null;
  /** Phases from now to the next race, e.g. "Build 7 → Peak 2 → Race week". */
  buildUp: string | null;
};

export function planReply(i: PlanInput): Reply {
  if (!i.race)
    return {
      text: "There's no race ahead, so there's no season plan. You're in the off-season.",
      links: [{ label: "Add a race", href: "/races" }],
      suggestions: ["Show my next 7 days"],
    };
  if (!i.phase)
    return {
      text: `Your next race is ${i.race.name} on ${formatDay(i.race.date, { weekday: true, year: true })}, but you don't have a season plan yet.`,
      links: [{ label: "Build my season plan", href: "/season/preview" }],
    };
  const live = i.weekSessions.filter((w) => w.status !== "skipped");
  const done = live.filter((w) => w.status === "completed").length;
  const minutes = live.reduce((a, w) => a + (mins(w) ?? 0), 0);
  const days = diffDays(i.today, i.race.date);
  const lines = [
    `${i.phase.label} phase, week ${i.phase.week} of ${i.phase.totalWeeks} toward ${i.race.name}. ${i.phase.blurb}`,
    live.length
      ? `This week: ${live.length} session${live.length === 1 ? "" : "s"} (${done} done), about ${Math.floor(minutes / 60)} h ${minutes % 60} min. ${live
          .filter((w) => /long|tempo|interval|race-pace|simulation/i.test(w.title))
          .map((w) => `${formatDay(w.workout_date, { weekday: true })} ${w.title}`)
          .join("; ")}`.trim()
      : "Nothing is planned this week.",
    `${i.race.name}: ${days === 0 ? "today" : days === 1 ? "tomorrow" : `${days} days`} away (${formatDay(i.race.date, { weekday: true })}). ${i.race.role}: ${i.race.taper}.`,
    ...(i.buildUp ? [`How it builds: ${i.buildUp}.`] : []),
  ];
  return {
    text: "Here's your season:",
    lines,
    links: [{ label: "Open the season plan", href: "/season" }],
    suggestions: ["Show my next 7 days"],
  };
}

export function weekAheadReply(today: string, sessions: Sess[]): Reply {
  const live = sessions.filter((w) => w.status !== "skipped").sort((a, b) => (a.workout_date < b.workout_date ? -1 : 1));
  if (!live.length)
    return {
      text: "Nothing is planned in the next 7 days.",
      links: [{ label: "Open Train", href: "/workouts" }],
    };
  const lines = live.map((w) => `${formatDay(w.workout_date, { weekday: true })}: ${w.title}${sessionDetail(w) ? ` (${sessionDetail(w)})` : ""}${w.status === "completed" ? ", done" : ""}`);
  const rest = [...Array(7)]
    .map((_, k) => addDays(today, k))
    .filter((d) => !live.some((w) => w.workout_date === d))
    .map((d) => formatDay(d, { weekday: true }));
  return {
    text: "Your next 7 days:",
    lines: [...lines, ...(rest.length ? [`Rest: ${rest.join(", ")}.`] : [])],
    links: [{ label: "Open Train", href: "/workouts" }],
  };
}

// ---- fuel -----------------------------------------------------------------------------------------------------

export type Macro = "protein" | "calories" | "carbs" | "fat";

/** A macro the question names, or null for "how am I doing on fuel". */
export function macroIn(t: string): Macro | null {
  if (/\bprotein\b/.test(t)) return "protein";
  if (/\bcarbs?\b|\bcarbohydrates?\b/.test(t)) return "carbs";
  if (/\bfat\b/.test(t)) return "fat";
  if (/\bcalor|\bcals?\b|\bkcal\b/.test(t)) return "calories";
  return null;
}

export function fuelLeftReply(macro: Macro, eaten: number, target: number | null, ideas: string[]): Reply {
  const unit = macro === "calories" ? "" : " g";
  const name = macro === "calories" ? "Calories" : macro[0].toUpperCase() + macro.slice(1);
  if (!target)
    return {
      text: `${name} so far today: ${Math.round(eaten)}${unit}. You haven't set a ${macro === "calories" ? "calorie" : macro} target, so I can't say what's left.`,
      links: [{ label: "Set targets", href: "/nutrition" }],
    };
  const left = Math.round(target - eaten);
  return {
    text: left > 0 ? `${left}${unit} ${macro} left today.` : `You're ${-left}${unit} over your ${macro} target.`,
    lines: [`${name}: ${Math.round(eaten)}${unit} of ${target}${unit} from your food log.`, ...(left > 0 && ideas.length ? [`To close it: ${ideas.join("; ")}.`] : [])],
    links: [{ label: "Open Fuel", href: "/nutrition" }],
  };
}

const HARD_RE = /long|tempo|interval|race-pace|simulation|brick|repeats|threshold/i;

export type AfterInput = {
  session: Sess | null;
  planned: boolean;
  remaining: {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
  };
  weightKg: number | null;
};

/** What to eat after a session: sized to the session and to what is still open in today's targets. */
export function afterSessionReply(i: AfterInput): Reply {
  const s = i.session;
  if (!s)
    return {
      text: "I don't see a finished or planned session today or yesterday to size a meal to. Tell me what you did, or log it, and I'll size it.",
      links: [{ label: "Open Train", href: "/workouts" }],
    };
  const m = mins(s) ?? 0;
  const endurance = s.sport !== "strength" && s.sport !== "mobility";
  const big = endurance && (m >= 75 || HARD_RE.test(s.title));
  const kg = i.weightKg;
  const carbs = !endurance ? "30-50 g" : big ? (kg ? `${Math.round(kg * 1.0)}-${Math.round(kg * 1.2)} g` : "60-90 g") : "30-60 g";
  const protein = kg ? `${Math.round(kg * 0.3)}-${Math.round(kg * 0.4)} g` : "25-40 g";
  const lines = [
    `${s.title}${m ? `, ${m} min` : ""} (${i.planned ? "planned" : "done"}). Within about an hour after it: ${protein} protein and ${carbs} carbs${big ? ", plus fluids and some salt" : ""}.`,
    big ? "A long or hard session empties glycogen, so carbs matter as much as protein here." : "A short or lighter session needs a normal meal, not a special one.",
    "Examples: rice with chicken and fruit; Greek yogurt with oats and a banana; a whey shake with a bagel.",
    ...(i.remaining.protein !== null || i.remaining.calories !== null
      ? [
          `Left in today's targets: ${[i.remaining.calories !== null ? `${Math.max(0, Math.round(i.remaining.calories))} cal` : null, i.remaining.protein !== null ? `${Math.max(0, Math.round(i.remaining.protein))} g protein` : null, i.remaining.carbs !== null ? `${Math.max(0, Math.round(i.remaining.carbs))} g carbs` : null].filter(Boolean).join(", ")}.`,
        ]
      : []),
    ...(kg ? [] : ["I sized this without your body weight; log a scan and I'll tailor it."]),
  ];
  return {
    text: i.planned ? "Here's how I'd eat after it:" : "Here's what I'd eat after it:",
    lines,
    links: [{ label: "Log food", href: "/nutrition/log" }],
  };
}

// ---- race readiness and long runs ---------------------------------------------------------------------------------

type Done = Pick<Workout, "title" | "sport" | "status" | "workout_date" | "actual_duration_min" | "planned_duration_min">;
const dur = (w: Done) => w.actual_duration_min ?? w.planned_duration_min ?? 0;

export type ReadyInput = {
  today: string;
  race: Pick<Race, "name" | "race_date" | "race_type" | "priority">;
  sessions: Done[];
  phaseText: string | null;
};

export function raceReadyReply(i: ReadyInput): Reply {
  const days = diffDays(i.today, i.race.race_date);
  if (days < 0) return { text: `${i.race.name} has already happened.` };
  const peaks = PEAKS[i.race.race_type];
  const weeks = Math.round(days / 7);
  const since = addDays(i.today, -28);
  const recent = i.sessions.filter((w) => w.workout_date >= since && w.workout_date < i.today);
  const done = recent.filter((w) => w.status === "completed");
  const missed = recent.filter((w) => w.status === "planned" || w.status === "skipped").length;
  const planned = done.length + missed;
  const lines: string[] = [`${i.race.name} is ${days} days (${weeks} week${weeks === 1 ? "" : "s"}) away${i.phaseText ? `. ${i.phaseText}` : ""}.`];
  if (done.length < 6) {
    lines.push(
      `I only see ${done.length} finished session${done.length === 1 ? "" : "s"} in the last 4 weeks, which is too little to judge readiness.`,
      "To judge it I need your sessions logged: at least a few weeks of runs or rides with their durations, and the long ones marked as long.",
    );
    return { text: "I can't call it yet.", lines };
  }
  const adherence = Math.round((done.length / planned) * 100);
  const longest = (sport: string) => Math.max(0, ...done.filter((w) => w.sport === sport).map(dur));
  const run = longest("run");
  const bike = longest("bike");
  lines.push(`Last 4 weeks: ${done.length} of ${planned} planned sessions done (${adherence}%).`);
  lines.push(`Longest run: ${run} min against a peak target of ${peaks.longRun} min for this race.`);
  if (peaks.longBike >= 90 && /triathlon/.test(i.race.race_type)) lines.push(`Longest ride: ${bike} min against a peak target of ${peaks.longBike} min.`);
  const need = days <= peaks.taperWeeks * 7 + 7 ? 0.85 : days <= 56 ? 0.6 : 0.4;
  const runRatio = run / peaks.longRun;
  const verdict = adherence >= 80 && runRatio >= need ? "On track" : adherence < 60 || runRatio < need * 0.7 ? "Behind" : "Close, with work to do";
  lines.push(
    verdict === "On track"
      ? "That's on track for this point in the build."
      : verdict === "Behind"
        ? `That's behind where you'd want to be ${weeks} weeks out. The two levers: more consistency, and stepping the long run up by about 10% a week.`
        : `Consistency or long-run length is a little short for ${weeks} weeks out. Protect the next long session.`,
  );
  lines.push("This reads your logged sessions only. It doesn't know about pace, fueling or how the long runs felt.");
  return { text: `${verdict}.`, lines };
}

export function longRunReply(i: { today: string; race: Pick<Race, "name" | "race_date" | "race_type"> | null; sessions: Done[]; scheduled: Sess | null }): Reply {
  const since = addDays(i.today, -42);
  const runs = i.sessions.filter((w) => w.sport === "run" && w.status === "completed" && w.workout_date >= since && w.workout_date < i.today);
  if (runs.length < 3)
    return {
      text: "I can't judge your long run yet.",
      lines: [`I see ${runs.length} finished run${runs.length === 1 ? "" : "s"} in the last 6 weeks. Log a few weeks of runs with their durations, including the long one, and I'll compare it with what your race needs.`],
    };
  const long = [...runs].sort((a, b) => dur(b) - dur(a))[0];
  const lines = [`Your longest recent run: ${dur(long)} min on ${formatDay(long.workout_date, { weekday: true })} (${runs.length} runs in 6 weeks).`];
  if (i.race) {
    const peak = PEAKS[i.race.race_type].longRun;
    const days = diffDays(i.today, i.race.race_date);
    lines.push(`${i.race.name} wants a peak long session of about ${peak} min, ${days} days from now. You're at ${Math.round((dur(long) / peak) * 100)}% of that.`);
    lines.push(
      dur(long) >= peak
        ? "That's enough length. Hold it and sharpen rather than going longer."
        : days <= 14
          ? "There's not enough time left to build much more; trust the taper."
          : `Keep adding about 10% a week until you reach ${peak} min, with an easier week every 4th.`,
    );
  } else lines.push("With no race on the calendar I can't say how long is long enough. Add a race and I'll size it.");
  if (i.scheduled) lines.push(`Your next scheduled long session: ${i.scheduled.title}, ${mins(i.scheduled) ?? "?"} min on ${formatDay(i.scheduled.workout_date, { weekday: true })}.`);
  return { text: "Here's how your long run looks:", lines };
}

// ---- a stalled lift -------------------------------------------------------------------------------------------------

export function stalledReply(exercise: string | null, asked: string | null, sessions: LiftSession[]): Reply {
  if (!exercise)
    return {
      text: asked ? `I don't have any logged sets matching "${asked}", so I can't say why it stalled.` : "Which lift? For example: why has my bench stalled?",
    };
  const rows = sessions
    .map((s) => {
      const done = s.sets.filter((x) => !x.skipped && x.reps !== null && x.weight);
      const top = done.reduce((m, x) => Math.max(m, x.weight ?? 0), 0);
      const reps = done.filter((x) => x.weight === top).map((x) => x.reps as number);
      const rpes = done.map((x) => x.rpe).filter((r): r is number => r !== null);
      return {
        date: s.date,
        top,
        topReps: reps.length ? Math.max(...reps) : 0,
        volume: done.reduce((a, x) => a + (x.weight ?? 0) * (x.reps ?? 0), 0),
        rpe: rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null,
      };
    })
    .filter((r) => r.top > 0);
  if (rows.length < 3)
    return {
      text: `I can't tell yet whether ${exercise} has stalled.`,
      lines: [`I only have ${rows.length} finished weighted session${rows.length === 1 ? "" : "s"}. Log at least 3 with weight, reps and RPE and I can read the trend.`],
    };
  const last = rows.slice(0, 4);
  const lines = [`${exercise}, last ${last.length} sessions (newest first): ${last.map((r) => `${r.top} lb x ${r.topReps}`).join(", ")}.`];
  const flat = last.every((r) => r.top <= last[last.length - 1].top);
  if (!flat)
    return {
      text: `${exercise} hasn't stalled by the numbers.`,
      lines: [...lines, `Your top weight went up in this stretch, from ${last[last.length - 1].top} lb to ${last[0].top} lb.`],
    };
  const rpe = last.map((r) => r.rpe).filter((r): r is number => r !== null);
  const avgRpe = rpe.length ? rpe.reduce((a, b) => a + b, 0) / rpe.length : null;
  const repsUp = last[0].topReps > last[last.length - 1].topReps;
  lines.push(`The top weight hasn't moved in ${last.length} sessions.`);
  if (avgRpe !== null) lines.push(`Average effort logged: RPE ${Math.round(avgRpe * 10) / 10}.`);
  else lines.push("No RPE is logged on these sets, so I can't tell if they're grinding or easy. Logging RPE helps.");
  lines.push(
    repsUp
      ? "Reps at the top weight are climbing, which is progress. Add weight once you hit the top of your rep range."
      : avgRpe !== null && avgRpe >= 9
        ? "Sets are already near max effort. That points to fatigue or too little recovery: take a lighter week, then rebuild."
        : "Common fixes: add a back-off set at 90% for volume, take a lighter week, check sleep and protein, or add 2.5 lb with an extra rep goal.",
  );
  return { text: `Yes, ${exercise} has stalled.`, lines };
}

// ---- pain, injury, illness ------------------------------------------------------------------------------------------

/** Plain voice, no jokes, no diagnosis. Points to a professional and keeps the plan adjustment as a proposal. */
export function injuryReply(hasSession: boolean): Reply {
  return {
    text: "I'm sorry, that sounds rough. I can't diagnose it.",
    lines: [
      "If the pain is sharp, getting worse, swollen, or comes with numbness, dizziness or a fever, see a doctor or physiotherapist before you train again. For chest pain or trouble breathing, get urgent care now.",
      "For ordinary soreness or a mild cold, easy movement is usually fine, but stop anything that hurts.",
      hasSession
        ? "I can take today's session off your plan or make it easier. Nothing changes unless you confirm."
        : "There's nothing planned today, so there's nothing to change right now. Tell me when you're back and I'll help you ease in.",
    ],
  };
}

export const INJURY_RE =
  /\b(hurts?|hurting|pain|painful|sprain(?:ed)?|strain(?:ed)?|pulled (?:a |my )?\w+|tweaked|injur(?:ed|y)|swollen|i(?:'m| am) (?:sick|ill)|feel(?:ing)? (?:sick|ill|dizzy|nauseous|feverish)|have (?:a |the )?(?:cold|flu|fever|covid)|fever|can'?t (?:run|walk|lift) (?:on|because))\b/;
