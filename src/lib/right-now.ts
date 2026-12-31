import { timeLabel } from "./day-plan";

/**
 * The one "right now" card on Home. Deterministic: it reads the clock, today's timeline and what is done, and picks a
 * single card. Done sessions stop being "up next". When the one thing it needs is missing, it asks for that thing.
 */

export type RNSession = { id: string; title: string; sport: string; minutes: number | null; start: number | null; status: string; completedAtMin: number | null };
export type SessionFuelText = { before?: string; during?: string; after?: string };

export type RNInput = {
  nowMin: number;
  sessions: RNSession[];
  tomorrow: RNSession[];
  checkedInToday: boolean;
  logged: { breakfast: boolean; lunch: boolean; dinner: boolean };
  planned: { lunch?: string; dinner?: string };
  fuel: Record<string, SessionFuelText>;
  inProgress: { id: string; title: string } | null;
  race: { name: string; daysOut: number } | null;
  carbLoad: string | null;
  workToday: string | null;
  prepTonight: string[];
  wakeTomorrowMin: number | null;
  hasWorkPattern: boolean;
};

export type RNKind = "during" | "pre" | "post" | "race" | "morning" | "meal" | "evening" | "rest" | "next" | "done" | "missing";
export type RNCard = { kind: RNKind; title: string; lines: string[]; actions: { label: string; href: string }[]; calm?: boolean };

const GEAR: Record<string, string> = {
  swim: "Suit, goggles, cap, towel.",
  bike: "Helmet, shoes, bottles filled, pump check.",
  run: "Shoes, watch charged, a gel in the pocket.",
  strength: "Water bottle, a towel, your log open.",
  hyrox: "Water bottle, towel, grips.",
};
const gear = (sport: string) => GEAR[sport] ?? "Water bottle and a towel.";
const at = (m: number | null) => (m === null ? "no time set" : timeLabel(m));
const live = (s: RNSession) => s.status !== "skipped" && s.sport !== "mobility";

/** Lights-out time for eight hours before the wake time. */
export function bedtime(wakeMin: number | null): string {
  const wake = wakeMin ?? 6 * 60 + 30;
  return timeLabel((((wake - 8 * 60) % 1440) + 1440) % 1440);
}

export function rightNow(i: RNInput): RNCard {
  const sessions = i.sessions.filter(live);
  const open = sessions.filter((s) => s.status === "planned" || s.status === "in_progress");
  const nextTimed = open.filter((s) => s.start !== null).sort((a, b) => a.start! - b.start!)[0];
  const open0 = (id: string) => ({ label: "Open session", href: `/workouts/${id}` });

  // 1. A session is open: the card is the session and its fuel reminder.
  if (i.inProgress) {
    const s = sessions.find((x) => x.id === i.inProgress!.id);
    return { kind: "during", title: `${i.inProgress.title} is open`, lines: [s && i.fuel[s.id]?.during ? `Fuel: ${i.fuel[s.id].during}` : "Fuel on the clock, not on hunger. Sip regularly."], actions: [{ label: "Back to the session", href: `/workouts/${i.inProgress.id}` }] };
  }

  // 2. Within 90 minutes of a timed session: the session, the gear, the specific food.
  if (nextTimed && nextTimed.start! - i.nowMin <= 90 && nextTimed.start! - i.nowMin >= -15) {
    const f = i.fuel[nextTimed.id]?.before;
    return {
      kind: "pre",
      title: `${nextTimed.title} at ${at(nextTimed.start)}`,
      lines: [f ? `Eat now: ${f}` : "Nothing in your pantry fits a pre-session snack. Add bananas or a bagel to the grocery list.", `Pack: ${gear(nextTimed.sport)}`],
      actions: [{ label: "Start session", href: `/workouts/${nextTimed.id}` }, { label: "Fuel plan", href: "/day" }],
    };
  }

  // 3. A session finished in the last two hours: recovery food, then how it felt.
  const justDone = sessions.filter((s) => s.status === "completed" && s.completedAtMin !== null && i.nowMin - s.completedAtMin >= 0 && i.nowMin - s.completedAtMin <= 120).sort((a, b) => b.completedAtMin! - a.completedAtMin!)[0];
  if (justDone) {
    const f = i.fuel[justDone.id]?.after;
    return { kind: "post", title: `Nice work on ${justDone.title}`, lines: [f ? `Recovery meal: ${f}` : "Protein and carbs within the hour.", "Log how it felt: effort and any soreness."], actions: [{ label: "Log how it felt", href: `/workouts/${justDone.id}` }, { label: "Recovery check-in", href: "/recovery" }] };
  }

  // 4. Race week: countdown, a short checklist, a calm tone.
  if (i.race && i.race.daysOut >= 0 && i.race.daysOut <= 7) {
    const d = i.race.daysOut;
    return {
      kind: "race",
      calm: true,
      title: d === 0 ? `${i.race.name} is today` : `${i.race.name} in ${d} day${d === 1 ? "" : "s"}`,
      lines: [d === 0 ? "Nothing new today. Eat what you know, start easy, trust the work." : "Easy and short sessions only. Sleep is the workout now.", ...(i.carbLoad && d <= 3 && d > 0 ? [i.carbLoad] : []), "Check gear, nutrition and race-morning timings tonight."],
      actions: [{ label: "Today", href: "/day" }],
    };
  }

  // 5. Morning: the day at a glance and the readiness check-in.
  if (i.nowMin >= 4 * 60 && i.nowMin < 10 * 60) {
    const lines = [i.workToday ? `Work: ${i.workToday}` : null, ...(sessions.length ? sessions.map((s) => `${at(s.start)}: ${s.title}${s.status === "completed" ? " (done)" : ""}`) : ["No sessions today."])].filter((x): x is string => !!x);
    return { kind: "morning", title: "Your day", lines, actions: i.checkedInToday ? [{ label: "Open today", href: "/day" }] : [{ label: "Check in (30 seconds)", href: "/recovery" }, { label: "Open today", href: "/day" }] };
  }

  // 6. Meal windows: the planned meal, or what can be made from the pantry.
  const lunch = i.nowMin >= 11 * 60 + 30 && i.nowMin < 14 * 60 && !i.logged.lunch;
  const dinner = i.nowMin >= 17 * 60 && i.nowMin < 20 * 60 + 30 && !i.logged.dinner;
  if (lunch || dinner) {
    const planned = lunch ? i.planned.lunch : i.planned.dinner;
    return { kind: "meal", title: lunch ? "Lunch" : "Dinner", lines: [planned ? `Planned: ${planned}` : "Nothing planned. See what you can make from the pantry."], actions: planned ? [{ label: "Log it", href: "/nutrition/log" }, { label: "What can I make?", href: "/nutrition/pantry" }] : [{ label: "What can I make?", href: "/nutrition/pantry" }] };
  }

  // 7. Evening: tomorrow, prep tonight, bedtime.
  if (i.nowMin >= 20 * 60 + 30 || i.nowMin < 4 * 60) {
    const t = i.tomorrow.filter(live);
    return {
      kind: "evening",
      title: "Tomorrow",
      lines: [...(t.length ? t.map((s) => `${at(s.start)}: ${s.title}`) : ["Rest day."]), ...(i.prepTonight.length ? [`Prep tonight: ${i.prepTonight.join(", ")}`] : []), `Lights out by ${bedtime(i.wakeTomorrowMin)} for eight hours.`],
      actions: [{ label: "Open tomorrow", href: "/day" }],
    };
  }

  // 8. A rest day outside the other windows: recovery focus.
  if (sessions.length === 0) {
    const t = i.tomorrow.filter(live)[0];
    return { kind: "rest", title: "Rest day", lines: ["Recovery is the work today: easy walk, stretching, protein at every meal, early night.", ...(t ? [`Tomorrow: ${t.title} at ${at(t.start)}.`] : [])], actions: [{ label: "Recovery", href: "/recovery" }] };
  }

  // 9. Everything done: say so. Otherwise the next session.
  if (open.length === 0) return { kind: "done", title: "Done for today", lines: ["Everything planned is finished. Eat, hydrate, rest."], actions: [{ label: "Tomorrow", href: "/day" }] };
  const next = nextTimed ?? open[0];
  if (next.start === null && !i.hasWorkPattern) {
    return { kind: "missing", title: `Up next: ${next.title}`, lines: ["I can plan around your day if I know it. Set your work week (WFH, office, off) once."], actions: [{ label: "Set my work week", href: "/day/work" }, open0(next.id)] };
  }
  return { kind: "next", title: `Up next: ${next.title}`, lines: [next.start === null ? "No start time yet. Pick one and I'll time the food around it." : `At ${at(next.start)}.`], actions: [open0(next.id), ...(next.start === null ? [{ label: "Set a time", href: "/day" }] : [])] };
}

/** "Build 1 · Week 3 of 8 · Alcatraz in 54 days", the line that is always on Home. */
export function headerLine(season: { label: string } | null, race: { name: string; daysOut: number } | null): string | null {
  const parts = [season?.label ?? null, race ? (race.daysOut === 0 ? `${race.name} is today` : `${race.name} in ${race.daysOut} day${race.daysOut === 1 ? "" : "s"}`) : null].filter((x): x is string => !!x);
  return parts.length ? parts.join(" · ") : null;
}
