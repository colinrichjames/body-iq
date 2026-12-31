import { diffDays, formatDay } from "./dates";
import type { CategoryScore } from "./insights";
import type { Suggestion } from "./progression";
import type { Readiness } from "./readiness";
import { remainingText, type DayTargets } from "./targets";
import { INJURY_RE, macroIn, sessionDetail, type Macro } from "./coach-reads";
import type { MealItem } from "./meals";
import type { BodyScan, Race, Workout } from "./types";

/**
 * The coach's deterministic brain: it matches what you typed to a question it can answer, and every answer is built
 * from numbers passed in (your logged data). It never makes a number up; with no data it says so.
 */

export type Intent =
  | { kind: "today" }
  | { kind: "plan" }
  | { kind: "week_ahead" }
  | { kind: "fuel" }
  | { kind: "fuel_left"; macro: Macro }
  | { kind: "fuel_after" }
  | { kind: "fuel_before" }
  | { kind: "stalled"; query: string | null }
  | { kind: "race_ready" }
  | { kind: "long_run" }
  | { kind: "injury" }
  | { kind: "lift_last"; query: string | null }
  | { kind: "lift_next"; query: string | null }
  | { kind: "body_weight" }
  | { kind: "score" }
  | { kind: "review" }
  | { kind: "readiness" }
  | { kind: "race" }
  | { kind: "session" }
  | { kind: "help" }
  | { kind: "unknown" };

export type ActionStatus = "proposed" | "applied" | "dismissed" | "undone" | "failed";
/** A change the coach proposes. Nothing happens until the user confirms the card. */
export type CardField = {
  key: string;
  label: string;
  kind: "number" | "select" | "date" | "toggle";
  value: string | number | boolean;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
};
export type ActionCard = {
  id: string;
  title: string;
  lines: string[];
  status: ActionStatus;
  result?: string;
  /** Values the user can change before confirming. */ fields?: CardField[];
};
/** What the conversation is about right now, sent back with the next question so "it", "that" and "tomorrow" resolve. */
export type Focus = {
  workoutId?: string;
  day?: string;
  topic?: "today" | "fuel" | "plan";
  meal?: { day: string; items: MealItem[] };
};
export type Reply = {
  text: string;
  lines?: string[];
  links?: { label: string; href: string }[];
  suggestions?: string[];
  actions?: ActionCard[];
  focus?: Focus;
  /** Written by the language model from the app's data. Shown with a note. */
  ai?: boolean;
};

export const STARTERS = [
  "What's today's workout?",
  "What does my training plan look like?",
  "How much protein do I have left?",
  "Should I go hard today?",
  "What's my Swole Score, and what's holding it back?",
  "Add a meal to today: two eggs and oatmeal",
  "Add a workout: squats 4x5 at 60 kg, then rows",
  "Review my week",
];

const LIFT_WORDS = "squat|bench|deadlift|press|row|curl|pull-?ups?|push-?ups?|lunges?|plank|hip thrust|pulldown|pushdown|leg press|rdl|dumbbell|barbell";

/** Picks the question from free text. Order matters: the more specific questions come first. */
export function parseIntent(raw: string): Intent {
  const t = raw
    .toLowerCase()
    .replace(/[?!.]+$/g, "")
    .trim();
  if (!t) return { kind: "help" };
  if (/^(help|what can you (do|answer)|commands?|how do(es)? this work)\b/.test(t)) return { kind: "help" };
  if (INJURY_RE.test(t) && !/\b(what|why|how)\b.*\b(pain|hurt)s?\b.*\b(means|mean|cause)/.test(t)) return { kind: "injury" };
  if (/\b(this|that) (session|workout)\b|about this (session|workout)/.test(t)) return { kind: "session" };
  if (/\b(stall(?:ed|ing)?|plateau(?:ed)?|stuck|not (?:going|moving) up|stopped (?:going|progressing))\b/.test(t))
    return {
      kind: "stalled",
      query:
        t
          .replace(/\b(why|has|have|is|my|the|stalled|stalling|stall|plateaued?|stuck|not|going|moving|up|did|does|lift)\b/g, " ")
          .replace(/\s+/g, " ")
          .trim() || null,
    };
  if (/\b(am i|are we|will i be|do i look) (ready|prepared|on track)\b|\bready for (the |my )?[a-z]/.test(t) && !/\bready to train\b|\bready (to )?(go|train|work)/.test(t)) return { kind: "race_ready" };
  if (/\blong (run|ride|session)\b.*\b(long enough|enough|too (short|long)|right|ok|okay|good)\b|\bis my long (run|ride) (long )?enough\b/.test(t)) return { kind: "long_run" };
  if (/\b(after|post)\b.*\b(run|ride|swim|workout|session|lift|gym|training)\b.*\b(eat|fuel|food|meal|snack|refuel)\b|\b(what|how)\b.*\b(eat|refuel|fuel)\b.*\bafter\b/.test(t)) return { kind: "fuel_after" };
  if (/\b(before|pre)\b.*\b(run|ride|swim|workout|session|lift|gym|training|bike|race)\b.*\b(eat|fuel|food|meal|snack)\b|\b(what|how)\b.*\b(eat|fuel|have)\b.*\bbefore\b/.test(t)) return { kind: "fuel_before" };
  if (/\b(next 7 days|next seven days|week ahead|this week|next week|rest of (the|my) week|coming week)\b/.test(t) && !/\b(review|how was)\b/.test(t)) return { kind: "week_ahead" };
  if (/\b(training plan|season|my plan|plan look|plan looks|periodi[sz]ation|phase|build ?up|buildup)\b/.test(t) && !/\btoday'?s?\b/.test(t)) return { kind: "plan" };
  if (/\b(weekly review|week in review|how was my week|review (of )?my week|my week in review)\b/.test(t)) return { kind: "review" };
  const lift = new RegExp(`\\b(${LIFT_WORDS})\\b`).test(t);
  const query = lift
    ? t
        .replace(/^.*?\b(?:my|the|on|for|of|did i|i)\s+/, "")
        .replace(/\b(last time|next time|weight|why|what|is|was|did|do|i|my|the|to|go|up|change[d]?|suggested|lift|lifted|squatted|benched)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim() || null
    : null;
  if (lift && /\b(why|next time|should i|go up|increase|suggest|how much)\b/.test(t) && !/\blast time\b/.test(t)) return { kind: "lift_next", query };
  if (lift && /\b(last|previous|did i|lifted|squatted|benched|history|pr|best)\b/.test(t)) return { kind: "lift_last", query };
  if (lift) return { kind: "lift_last", query };
  if (/\b(why|what).*(weight|scale|lbs?|pounds)\b|\b(weight|scale)\b.*\b(change|changed|up|down|gain|lose|trend)\b|\bam i (losing|gaining)\b|\bbody ?weight\b/.test(t)) return { kind: "body_weight" };
  if (/\b(score|swole|body iq)\b/.test(t)) return { kind: "score" };
  if (/\b(ready|readiness|recover|recovery|sore|tired|rest day|train hard|take it easy|go hard|push hard|go easy|hard today|hard session)\b/.test(t)) return { kind: "readiness" };
  if (/\b(left|remaining|need|more|short|still|to go|hit|reach|close)\b/.test(t) && macroIn(t)) return { kind: "fuel_left", macro: macroIn(t)! };
  if (/\b(fuel|calories?|cal|protein|carbs?|macros?|eat|eaten|ate|food|target)\b/.test(t)) return { kind: "fuel" };
  if (/\b(race|marathon|hyrox|half|triathlon|taper)\b/.test(t)) return { kind: "race" };
  if (/\b(today|workout|session|train|training|plan|run|lift|gym|schedule)\b/.test(t)) return { kind: "today" };
  return { kind: "unknown" };
}

/** The logged exercise name that best matches the words typed ("squat" finds "Back Squat"). Most recent first in `names`. */
export function findExercise(query: string | null, names: string[]): string | null {
  const q = (query ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim();
  if (!q) return null;
  const words = q
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .map((w) => w.replace(/s$/, ""));
  if (!words.length) return null;
  const exact = names.find((n) => n.toLowerCase() === q);
  if (exact) return exact;
  return names.find((n) => words.every((w) => n.toLowerCase().includes(w))) ?? names.find((n) => words.some((w) => n.toLowerCase().includes(w))) ?? null;
}

const lbs = (n: number) => `${Math.round(n * 10) / 10} lb`;
const min = (w: Pick<Workout, "planned_duration_min" | "actual_duration_min" | "status">) => (w.status === "completed" ? (w.actual_duration_min ?? w.planned_duration_min) : (w.planned_duration_min ?? w.actual_duration_min));

export const helpReply = (): Reply => ({
  text: "I answer from what you've logged, and I say so when I don't have the data. Try one of these:",
  suggestions: STARTERS,
});

export const unknownReply = (): Reply => ({
  text: "I can't answer that from your data yet. I can cover your sessions, fuel, lifts, weight, Swole Score, readiness and races.",
  suggestions: STARTERS,
});

/** What a session holds beyond the title line: exercises or distance. The minutes are already on the title line. */
const detailLine = (w: Workout) => sessionDetail(w).replace(/,? ?\d+ min$/, "");

export function todayReply(today: string, todays: Workout[], upcoming: Workout | null, dayWord = "today"): Reply {
  const live = todays.filter((w) => w.status !== "skipped");
  const nextUp = upcoming
    ? [`Next up: ${upcoming.title}, ${formatDay(upcoming.workout_date)}${min(upcoming) ? `, ${min(upcoming)} min` : ""}${sessionDetail(upcoming) ? ` (${sessionDetail(upcoming)})` : ""}.`]
    : ["No upcoming sessions are scheduled."];
  if (!live.length) {
    return {
      text: todays.length ? `${dayWord === "today" ? "Today's" : `${dayWord[0].toUpperCase()}${dayWord.slice(1)}'s`} session is marked skipped.` : `Nothing is planned for ${dayWord}.`,
      lines: nextUp,
      links: [{ label: "Open Train", href: "/workouts" }],
      focus: { day: today, topic: "today" },
    };
  }
  const allDone = live.every((w) => w.status === "completed");
  const lines = live.flatMap((w) => [
    `${w.title}${min(w) ? `, ${min(w)} min` : ""} (${w.status === "completed" ? "done" : w.status === "in_progress" ? "in progress" : "planned"})`,
    ...(detailLine(w) && w.status !== "completed" ? [`   ${detailLine(w)}`] : []),
  ]);
  return {
    text: live.length === 1 ? `You have one session ${dayWord}:` : `You have ${live.length} sessions ${dayWord}:`,
    lines: allDone ? [...lines, "That's everything for the day.", ...nextUp] : lines,
    links: live.map((w) => ({ label: w.title, href: `/workouts/${w.id}` })),
    focus: {
      workoutId: (live.find((w) => w.status !== "completed") ?? live[0]).id,
      day: today,
      topic: "today",
    },
  };
}

export function fuelReply(
  day: string,
  totals: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  } | null,
  t: DayTargets,
): Reply {
  if (!totals || totals.calories <= 0) {
    return {
      text: "Nothing is logged for today yet.",
      lines: [t.calories ? `Your target is ${t.calories} cal${t.protein ? `, ${t.protein} g protein` : ""}.` : "You haven't set a calorie target yet."],
      links: [{ label: "Log food", href: "/nutrition/log" }],
    };
  }
  const row = (label: string, eaten: number, target: number | null, unit: string) =>
    target ? `${label}: ${Math.round(eaten)}${unit} of ${target}${unit} (${remainingText(target, eaten, unit)})` : `${label}: ${Math.round(eaten)}${unit} (no target set)`;
  return {
    text: `Here is ${day} so far, from your food log:`,
    lines: [row("Calories", totals.calories, t.calories, ""), row("Protein", totals.protein, t.protein, " g"), row("Carbs", totals.carbs, t.carbs, " g"), row("Fat", totals.fat, t.fat, " g")],
    links: [{ label: "Open Fuel", href: "/nutrition" }],
  };
}

export type LiftSession = {
  date: string;
  sets: {
    weight: number | null;
    reps: number | null;
    rpe: number | null;
    skipped: boolean;
  }[];
};

export function lastLiftReply(exercise: string | null, asked: string | null, sessions: LiftSession[]): Reply {
  if (!exercise) {
    return {
      text: asked ? `I don't have any logged sets matching "${asked}".` : "Which lift? For example: what did I squat last time?",
      suggestions: ["What did I squat last time?", "What did I bench last time?"],
    };
  }
  const last = sessions[0];
  if (!last) return { text: `I don't have any finished sets for ${exercise} yet.` };
  const done = last.sets.filter((s) => !s.skipped && s.reps !== null);
  const skipped = last.sets.filter((s) => s.skipped).length;
  const line = done.map((s) => `${s.weight ? `${lbs(s.weight)} × ` : ""}${s.reps}${s.rpe ? ` @${s.rpe}` : ""}`).join(", ");
  const best = done.reduce<number | null>((a, s) => (s.weight && (a === null || s.weight > a) ? s.weight : a), null);
  return {
    text: `${exercise}, last done ${formatDay(last.date, { weekday: true })}:`,
    lines: [
      line || "No completed sets were logged that day.",
      ...(skipped ? [`${skipped} set${skipped === 1 ? "" : "s"} skipped.`] : []),
      ...(best && sessions.length > 1 ? [`Seen in ${sessions.length} recent sessions; heaviest that day was ${lbs(best)}.`] : []),
    ],
  };
}

export function nextLiftReply(exercise: string | null, asked: string | null, sug: Suggestion | null, reps: number | null): Reply {
  if (!exercise)
    return {
      text: asked ? `I don't have any logged sets matching "${asked}", so I can't say.` : "Which lift? For example: should I go up on squat?",
    };
  if (!sug)
    return {
      text: `I don't have enough finished, weighted sets of ${exercise} to suggest a weight.`,
    };
  const verb = sug.weight > sug.from ? `up from ${lbs(sug.from)} to ${lbs(sug.weight)}` : sug.weight < sug.from ? `down from ${lbs(sug.from)} to ${lbs(sug.weight)}` : `stay at ${lbs(sug.weight)}`;
  return {
    text: `${exercise}: ${verb}.`,
    lines: [sug.reason, ...(reps ? [`Worked out for ${reps} reps, from your recent sessions.`] : [])],
  };
}

export function bodyWeightReply(
  scans: BodyScan[],
  opts: {
    trendWeight: number | null;
    ratePerWeek: number | null;
    avgCalories: number | null;
    targetCalories: number | null;
    loggedDays: number;
  },
): Reply {
  const [a, b] = scans.filter((s) => s.weight_lb !== null);
  const lines: string[] = [];
  if (a && b) {
    const d = Math.round((Number(a.weight_lb) - Number(b.weight_lb)) * 10) / 10;
    lines.push(`Latest scan ${lbs(Number(a.weight_lb))} on ${formatDay(a.scanned_at.slice(0, 10))}; the one before was ${lbs(Number(b.weight_lb))} on ${formatDay(b.scanned_at.slice(0, 10))} (${d > 0 ? "+" : ""}${d} lb).`);
  } else if (a) {
    lines.push(`Your only scan is ${lbs(Number(a.weight_lb))} on ${formatDay(a.scanned_at.slice(0, 10))}, so there is nothing to compare yet.`);
  }
  if (opts.trendWeight !== null) lines.push(`Smoothed trend: ${lbs(opts.trendWeight)}${opts.ratePerWeek !== null ? `, ${opts.ratePerWeek > 0 ? "+" : ""}${Math.round(opts.ratePerWeek * 10) / 10} lb/week` : ""}.`);
  if (opts.avgCalories !== null && opts.loggedDays >= 3) {
    lines.push(`You logged food on ${opts.loggedDays} of the last 7 days, averaging ${Math.round(opts.avgCalories)} cal${opts.targetCalories ? ` against a ${opts.targetCalories} cal target` : ""}.`);
  }
  if (!lines.length)
    return {
      text: "I don't have any weight logged yet, so I can't say what changed.",
      links: [{ label: "Log a scan", href: "/scans" }],
    };
  return {
    text: "Here is what your logs show:",
    lines: [...lines, "Daily scale changes mostly come from water, food in the gut and salt, which I can't see. I can only point to what's logged."],
    links: [{ label: "Open scans", href: "/scans" }],
  };
}

export function scoreReply(score: number | null, available: number, categories: CategoryScore[]): Reply {
  if (score === null || available < 3) {
    return {
      text: `Your Swole Score needs 3 of 5 categories with data; ${available} ${available === 1 ? "has" : "have"} data so far.`,
      lines: categories.map((c) => `${c.label}: ${c.score === null ? `no score${c.missing ? ` (missing: ${c.missing})` : ""}` : `${c.score} / ${c.max}`}`),
    };
  }
  const scored = categories.filter((c) => c.score !== null);
  const weakest = [...scored].sort((a, b) => a.score! / a.max - b.score! / b.max)[0];
  const pillar = weakest
    ? (
        {
          nutrition: "Fuel",
          training: "Train",
          activity: "Train",
          recovery: "Recover",
          body: "Fuel",
        } as const
      )[weakest.key]
    : null;
  return {
    text: `Your Swole Score is ${score}${available < 5 ? " (provisional)" : ""}:`,
    lines: [
      ...categories.map((c) => `${c.label}: ${c.score === null ? `no score${c.missing ? ` (missing: ${c.missing})` : ""}` : `${c.score} / ${c.max}. ${c.note}`}`),
      ...(weakest ? [`What's holding it back: ${weakest.label} (${pillar}), ${weakest.score} of ${weakest.max}. ${weakest.note} ${weakest.rule}`] : []),
    ],
    links: [{ label: "Open the breakdown", href: "/dashboard" }],
  };
}

export function readinessReply(r: Readiness | null, hardToday: Workout | null): Reply {
  if (!r)
    return {
      text: "I don't have any sleep, soreness or Garmin data yet, so I can't judge readiness.",
      links: [{ label: "Do a check-in", href: "/recovery" }],
    };
  const rec = hardToday
    ? r.status === "green"
      ? `Go ahead with ${hardToday.title} as planned: your numbers support it.`
      : r.status === "amber"
        ? `I'd keep ${hardToday.title} but trim it, or hold the intensity at moderate.`
        : `I'd skip the hard effort in ${hardToday.title} today and go easy or rest.`
    : r.status === "green"
      ? "Nothing hard is planned today. If you feel good, you could add quality, but the plan doesn't need it."
      : r.status === "amber"
        ? "Nothing hard is planned today, and I'd keep it that way."
        : "Rest or easy movement today.";
  return {
    text: `${r.headline} (${r.status}).`,
    lines: [...r.reasons, rec],
    links: [{ label: "Open recovery", href: "/recovery" }],
  };
}

export function raceReply(race: Race | null, today: string, phase: string | null): Reply {
  if (!race)
    return {
      text: "You don't have an upcoming race saved.",
      links: [{ label: "Add a race", href: "/races" }],
    };
  const d = diffDays(today, race.race_date);
  return {
    text: `${race.name} is ${d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`} (${formatDay(race.race_date, { weekday: true, year: true })}).`,
    lines: [...(phase ? [phase] : []), ...(race.goal_time_sec ? [] : ["No goal time is set."])],
    links: [{ label: "Open race", href: `/races/${race.id}` }],
  };
}

export function sessionReply(
  w: Workout | null,
  sets: {
    exercise: string;
    weight: number | null;
    reps: number | null;
    skipped: boolean;
  }[],
): Reply {
  if (!w)
    return {
      text: "Open a session and tap Ask coach there, and I'll talk about that one.",
    };
  const done = sets.filter((s) => !s.skipped && s.reps !== null).length;
  const skipped = sets.filter((s) => s.skipped).length;
  const lines = [`${w.status === "completed" ? "Done" : w.status === "in_progress" ? "In progress" : w.status === "skipped" ? "Skipped" : "Planned"} for ${formatDay(w.workout_date, { weekday: true })}${min(w) ? `, ${min(w)} min` : ""}.`];
  if (sets.length) lines.push(`${done} set${done === 1 ? "" : "s"} logged${skipped ? `, ${skipped} skipped` : ""}.`);
  if (w.actual_distance_km) lines.push(`Distance logged: ${Math.round(Number(w.actual_distance_km) * 100) / 100} km.`);
  if (w.rpe) lines.push(`Effort: RPE ${w.rpe}.`);
  return {
    text: `${w.title}:`,
    lines,
    links: [{ label: "Open session", href: `/workouts/${w.id}` }],
  };
}
