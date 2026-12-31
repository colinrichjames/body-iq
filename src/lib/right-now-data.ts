import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, diffDays } from "./dates";
import { loadDayData } from "./day-data";
import { MODE_SHORT, toMin } from "./day-plan";
import { CARB_PER_KG, sanitizeFuel } from "./fuel-plan";
import { loadPantry } from "./pantry-data";
import { headerLine, rightNow, type RNCard, type RNSession, type SessionFuelText } from "./right-now";
import { loadSeasonContext } from "./season-data";
import { SEASON_PHASE_LABEL } from "./season";
import { sessionFuel, type FuelSlot } from "./session-fuel";
import type { Workout } from "./types";

/** Minutes after local midnight for a moment, in the viewer's time zone. */
export function localMinutes(tz: string, at: Date): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(at);
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return (n("hour") % 24) * 60 + n("minute");
}

const slotText = (s: FuelSlot) => {
  const o = s.options[0];
  return o?.picks.length ? `${o.picks.map((p) => `${p.label} ${p.name}`).join(" + ")} (${s.timeText})` : undefined;
};

export async function loadRightNow(supabase: SupabaseClient, userId: string, today: string, tz: string, now = new Date()): Promise<{ card: RNCard; header: string | null }> {
  const tomorrow = addDays(today, 1);
  const nowMin = localMinutes(tz, now);
  const [data, pantry, ctx, checkin, food, planned] = await Promise.all([
    loadDayData(supabase, userId, [today, tomorrow]),
    loadPantry(supabase),
    loadSeasonContext(supabase, userId, today),
    supabase.from("recovery_checkins").select("day").eq("day", today).limit(1),
    supabase.from("food_entries").select("meal").eq("day", today),
    supabase.from("planned_meals").select("day,meal,name,prep").in("day", [today, tomorrow]),
  ]);

  const toSession = (w: Workout): RNSession => ({
    id: w.id,
    title: w.title,
    sport: w.sport,
    minutes: w.planned_duration_min ?? w.actual_duration_min,
    start: w.start_time ? toMin(w.start_time) : null,
    status: w.status,
    completedAtMin: w.completed_at && w.status === "completed" && new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(w.completed_at)) === today ? localMinutes(tz, new Date(w.completed_at)) : null,
  });
  const todays = data.workouts.filter((w) => w.workout_date === today);
  const sessions = todays.map(toSession);
  const tom = data.workouts.filter((w) => w.workout_date === tomorrow).map(toSession);

  // Specific pantry food for today's sessions, keyed by session.
  const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  const fed = todays.filter((w) => w.status !== "skipped" && w.sport !== "mobility");
  const plan = sessionFuel({ sessions: fed.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? w.actual_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })), pantry, setup, date: today, today, weightLb: setup?.weightLb ?? 170 });
  const order = fed.slice().sort((a, b) => (a.start_time ?? "99") < (b.start_time ?? "99") ? -1 : 1).map((w) => w.id);
  const fuel: Record<string, SessionFuelText> = {};
  for (const sl of plan.slots) {
    const id = sl.id.split(":")[0];
    const text = slotText(sl);
    if (!text) continue;
    fuel[id] = fuel[id] ?? {};
    if (sl.when === "before") fuel[id].before = text;
    else if (sl.when === "during") fuel[id].during = text;
    else if (sl.when === "after") fuel[id].after = text;
    else {
      fuel[id].after = text;
      const nxt = order[order.indexOf(id) + 1];
      if (nxt) (fuel[nxt] = fuel[nxt] ?? {}).before = text;
    }
  }

  const w = ctx.active?.weeks.find((x) => today >= x.weekStart && today <= x.weekEnd);
  const next = ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const race = next ? { name: next.name, daysOut: diffDays(today, next.date) } : null;
  const season = w ? { label: `${SEASON_PHASE_LABEL[w.phase]} · Week ${w.segWeek} of ${w.segTotal}` } : null;
  const kg = (setup?.weightLb ?? 170) / 2.2046;
  const [lo, hi] = CARB_PER_KG.long;

  const meals = new Set((food.data ?? []).map((f) => String(f.meal)));
  const pm = planned.data ?? [];
  const nameFor = (day: string, meal: string) => pm.find((m) => String(m.day) === day && m.meal === meal)?.name as string | undefined;
  const tomorrowWork = data.work[tomorrow];
  const wake = [...tom.filter((s) => s.start !== null && s.status !== "skipped").map((s) => s.start! - 60), tomorrowWork?.start ? toMin(tomorrowWork.start) - 90 : null].filter((x): x is number => x !== null);

  const card = rightNow({
    nowMin,
    sessions,
    tomorrow: tom,
    checkedInToday: (checkin.data ?? []).length > 0,
    logged: { breakfast: meals.has("breakfast"), lunch: meals.has("lunch"), dinner: meals.has("dinner") },
    planned: { lunch: nameFor(today, "lunch"), dinner: nameFor(today, "dinner") },
    fuel,
    inProgress: todays.find((x) => x.status === "in_progress") ? { id: todays.find((x) => x.status === "in_progress")!.id, title: todays.find((x) => x.status === "in_progress")!.title } : null,
    race,
    carbLoad: `Carb-load: about ${Math.round(lo * kg)} to ${Math.round(hi * kg)} g of carbs a day (${lo} to ${hi} g/kg). Low fibre, familiar foods.`,
    workToday: data.work[today] ? MODE_SHORT[data.work[today]!.mode] : null,
    prepTonight: pm.filter((m) => String(m.day) === tomorrow && m.prep).map((m) => String(m.name)),
    wakeTomorrowMin: wake.length ? Math.min(...wake) : null,
    hasWorkPattern: Object.keys(data.pattern ?? {}).length > 0,
  });
  return { card, header: headerLine(season, race) };
}
