import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, startOfWeek } from "./dates";
import { loadDayData } from "./day-data";
import { MODE_SHORT } from "./day-plan";
import { sanitizeFuel } from "./fuel-plan";
import { loadGrocery, loadPantry } from "./pantry-data";
import { newestScanFirst } from "./scan-order";
import { sessionFuel } from "./session-fuel";
import { buildCard, type Card, type CardInput, type ShareOptions } from "./share-card";
import { dayPlan, } from "./targets";
import { toMin } from "./day-plan";

/** Loads only what the switches allow, then builds the snapshot. A switch that is off never queries its data. */
export async function snapshotFor(supabase: SupabaseClient, userId: string, kind: "day" | "week", anchor: string, opts: ShareOptions, today: string): Promise<{ card: Card; anchor: string }> {
  const first = kind === "week" ? startOfWeek(anchor) : anchor;
  const days = kind === "week" ? Array.from({ length: 7 }, (_, i) => addDays(first, i)) : [anchor];
  const data = await loadDayData(supabase, userId, days);

  const sessions: CardInput["sessions"] = {};
  const work: CardInput["work"] = {};
  for (const d of days) {
    sessions[d] = data.workouts
      .filter((w) => w.workout_date === d && w.sport !== "mobility")
      .map((w) => ({ title: w.title, sport: w.sport, minutes: w.status === "completed" ? (w.actual_duration_min ?? w.planned_duration_min) : w.planned_duration_min, start: w.start_time ? w.start_time.slice(0, 5) : null, status: w.status, distanceKm: w.planned_distance_km ?? null }));
    work[d] = opts.work && data.work[d] ? MODE_SHORT[data.work[d]!.mode] : null;
  }

  const food: CardInput["food"] = {};
  if (opts.food) {
    const { data: pm } = await supabase.from("planned_meals").select("day,meal,name").gte("day", days[0]).lte("day", days[days.length - 1]).order("created_at");
    for (const d of days) {
      const t = dayPlan(d, data.workouts.filter((w) => w.workout_date === d), data.profile).today;
      food[d] = { calories: t.calories === null ? null : Math.round(t.calories), protein: t.protein === null ? null : Math.round(t.protein), carbs: t.carbs === null ? null : Math.round(t.carbs), fat: t.fat === null ? null : Math.round(t.fat), meals: (pm ?? []).filter((m) => String(m.day) === d).map((m) => ({ meal: String(m.meal), name: String(m.name) })) };
    }
  }

  const pantryOut: CardInput["pantry"] = {};
  if (opts.pantry) {
    const pantry = await loadPantry(supabase);
    const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
    for (const d of days) {
      const ws = data.workouts.filter((w) => w.workout_date === d && w.status !== "skipped" && w.sport !== "mobility");
      if (!ws.length) continue;
      const f = sessionFuel({ sessions: ws.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })), pantry, setup, date: d, today, weightLb: setup?.weightLb ?? 170 });
      pantryOut[d] = f.slots.flatMap((sl) => (sl.options[0]?.picks ?? []).map((p) => `${sl.when}: ${p.name} (${p.label})`));
    }
  }

  const grocery = opts.grocery ? (await loadGrocery(supabase)).filter((g) => !g.checked).map((g) => g.name) : [];

  let weightLb: number | null = null;
  let bodyFatPct: number | null = null;
  if (opts.weight) {
    const { data: w } = await supabase.from("weigh_ins").select("weight_lb").order("day", { ascending: false }).limit(1);
    weightLb = w?.[0]?.weight_lb !== undefined ? Number(w[0].weight_lb) : null;
  }
  if (opts.bodyFat) {
    const { data: s } = await newestScanFirst(supabase.from("body_scans").select("body_fat_pct")).limit(1);
    const v = (s as { body_fat_pct: number | null }[] | null)?.[0]?.body_fat_pct;
    bodyFatPct = v === null || v === undefined ? null : Number(v);
  }

  const card = buildCard({ kind, anchor: first, days, updated: new Date().toISOString(), sessions, work, food, pantry: pantryOut, grocery, weightLb, bodyFatPct }, opts);
  return { card, anchor: first };
}
