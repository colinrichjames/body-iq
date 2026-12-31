import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, diffDays, startOfWeek } from "../dates";
import { loadDayData } from "../day-data";
import { MODE_SHORT, weekTotals } from "../day-plan";
import { dayType, sanitizeFuel } from "../fuel-plan";
import { sessionFuel } from "../session-fuel";
import { toMin } from "../day-plan";
import { loadPantry } from "../pantry-data";
import { isUseSoon } from "../pantry";
import { loadSeasonContext } from "../season-data";
import { SEASON_PHASE_LABEL } from "../season";
import { dayPlan } from "../targets";
import { getTimeZone } from "../today";
import { buildPacket, type Packet, type PacketInput, type Section } from "./context";

const hhmm = (tz: string, now: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);

/** Loads only the requested sections. A section that is not asked for is never queried. */
export async function loadPacket(supabase: SupabaseClient, userId: string, today: string, want: Section[], now = new Date()): Promise<Packet> {
  const input: PacketInput = {};
  const needs = (s: Section) => want.includes(s);
  const monday = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const data = needs("today") || needs("week") || needs("macros") ? await loadDayData(supabase, userId, days) : null;

  if (needs("now")) {
    const tz = await getTimeZone();
    input.now = { date: today, time: hhmm(tz, now), timeZone: tz };
  }
  if (needs("season")) {
    const ctx = await loadSeasonContext(supabase, userId, today);
    const w = ctx.active?.weeks.find((x) => today >= x.weekStart && today <= x.weekEnd);
    input.season = w
      ? {
          phase: SEASON_PHASE_LABEL[w.phase],
          week: w.segWeek,
          of: w.segTotal,
          flags: [w.note].filter((x): x is string => !!x),
          races: ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 3).map((r) => ({ name: r.name, date: r.date, daysOut: diffDays(today, r.date) })),
        }
      : null;
  }
  if (data && needs("today")) {
    const ws = data.workouts.filter((w) => w.workout_date === today);
    const { data: food } = await supabase.from("food_entries").select("meal,calories").eq("day", today);
    const byMeal = new Map<string, number>();
    for (const f of food ?? []) byMeal.set(String(f.meal), (byMeal.get(String(f.meal)) ?? 0) + Number(f.calories));
    input.today = {
      work: data.work[today] ? MODE_SHORT[data.work[today]!.mode] : null,
      dayType: dayType(ws.filter((w) => w.status !== "skipped")),
      sessions: ws.map((w) => ({ title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? w.actual_duration_min, start: w.start_time ? w.start_time.slice(0, 5) : null, status: w.status })),
      meals: [...byMeal.entries()].map(([meal, calories]) => ({ meal, calories: Math.round(calories) })),
    };
  }
  if (data && needs("week")) {
    const t = weekTotals(data.workouts.filter((w) => w.workout_date >= days[0] && w.workout_date <= days[6]));
    input.week = { hours: Math.round((t.plannedMin / 60) * 10) / 10, sessions: t.sessions, done: t.done, completionPct: t.completionPct, bySport: { swim: t.bySport.swim.min, bike: t.bySport.bike.min, run: t.bySport.run.min }, strength: t.strength, longestRideMin: t.longestRideMin, longestRunMin: t.longestRunMin };
  }
  if (needs("pantry")) {
    const p = await loadPantry(supabase);
    input.pantry = p.map((x) => ({ name: x.name, qty: x.qty, status: x.status, useSoon: isUseSoon(x, today) }));
  }
  if (data && needs("fuel")) {
    const pantry = await loadPantry(supabase);
    const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
    const ws = data.workouts.filter((w) => w.workout_date === today && w.status !== "skipped" && w.sport !== "mobility");
    const f = sessionFuel({ sessions: ws.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? w.actual_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })), pantry, setup, date: today, today, weightLb: setup?.weightLb ?? 170 });
    input.fuel = f.slots.map((sl) => {
      const o = sl.options[0];
      return { session: sl.title, when: sl.when, time: sl.timeText, foods: o?.picks.length ? o.picks.map((p) => `${p.label} ${p.name}`).join(" + ") : `nothing in the pantry fits (goal ${sl.goal.carbs} g carbs${sl.goal.protein ? `, ${sl.goal.protein} g protein` : ""})`, macros: o?.picks.length ? `${o.totals.calories} cal, ${o.totals.carbs_g} g carbs, ${o.totals.protein_g} g protein` : "" };
    });
  }
  if (data && needs("macros")) {
    const ws = data.workouts.filter((w) => w.workout_date === today);
    const plan = dayPlan(today, ws, data.profile).today;
    const { data: food } = await supabase.from("food_entries").select("calories,protein_g,carbs_g,fat_g").eq("day", today);
    const sum = (k: string) => Math.round((food ?? []).reduce((n, f) => n + Number((f as Record<string, unknown>)[k] ?? 0), 0));
    input.macros = { target: { calories: plan.calories, protein: plan.protein, carbs: plan.carbs, fat: plan.fat }, eaten: { calories: sum("calories"), protein: sum("protein_g"), carbs: sum("carbs_g"), fat: sum("fat_g") } };
  }
  return buildPacket(input, want);
}
