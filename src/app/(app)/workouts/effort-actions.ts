"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { adjustEndurance, adjustStrength, effortQuote, withAdjustment } from "@/lib/effort-adjust";
import { alternativesFor, movementOf, MOVEMENTS } from "@/lib/exercise-catalog";
import { loadHistory } from "@/lib/progression-data";
import { sanitizeSeasonPrefs } from "@/lib/season";
import type { Effort } from "@/lib/session-library";
import { getToday } from "@/lib/today";
import type { Workout } from "@/lib/types";

const EFFORTS: Effort[] = ["easy", "right", "hard"];

/**
 * One-tap rating after a session. It is saved on the session, and the next planned session of the same type is adjusted
 * (loads for strength, length for cardio) with the reason written on it, so the change is always visible.
 */
export async function rateEffort(workoutId: string, effort: string): Promise<{ ok: boolean; message: string }> {
  if (!EFFORTS.includes(effort as Effort)) return { ok: false, message: "Pick one of the three." };
  const e = effort as Effort;
  const { supabase } = await requireUser();
  const { data: w } = await supabase.from("workouts").select("*").eq("id", workoutId).maybeSingle<Workout>();
  if (!w) return { ok: false, message: "I can't find that session." };
  if (w.status !== "completed") return { ok: false, message: "Rate a session once it's done." };
  const { error } = await supabase.from("workouts").update({ effort: e }).eq("id", w.id);
  if (error) return { ok: false, message: "Couldn't save that." };

  const { data: next } = await supabase.from("workouts").select("*").eq("status", "planned").eq("title", w.title).eq("sport", w.sport).gt("workout_date", w.workout_date).order("workout_date").limit(1).maybeSingle<Workout>();
  revalidatePath("/", "layout");
  if (!next) return { ok: true, message: `Saved: ${effortQuote(e)}. No later ${w.title} is planned to adjust.` };

  if (w.sport === "strength" && next.structure?.exercises?.length) {
    const history = await loadHistory(supabase, await getToday(), { names: next.structure.exercises.map((x) => x.name), days: 120 });
    const adj = adjustStrength(next.structure, history, e);
    const summary = adj.changed ? adj.lines.filter((l) => !l.endsWith("same weight")).slice(0, 2).join(", ") : "same loads";
    await supabase.from("workouts").update({ structure: adj.structure, purpose: withAdjustment(next.purpose, `${summary} — last time was '${effortQuote(e)}'`) }).eq("id", next.id);
    return { ok: true, message: `Saved: ${effortQuote(e)}. Next ${next.title}: ${summary}.` };
  }
  const adj = adjustEndurance(next, e);
  if (adj && adj.delta !== 0) {
    await supabase.from("workouts").update({ planned_duration_min: adj.minutes, structure: adj.structure, purpose: withAdjustment(next.purpose, `${adj.delta > 0 ? "+" : "-"}${Math.abs(adj.delta)} min — last time was '${effortQuote(e)}'`) }).eq("id", next.id);
    return { ok: true, message: `Saved: ${effortQuote(e)}. Next ${next.title}: ${adj.minutes} min (${adj.delta > 0 ? "+" : "-"}${Math.abs(adj.delta)}).` };
  }
  return { ok: true, message: `Saved: ${effortQuote(e)}. Next ${next.title} stays as planned.` };
}

/**
 * Swaps one exercise in a planned strength session for another of the same movement. The swap is remembered for future
 * sessions, and planned generated sessions from today on that use the same exercise are updated to match.
 */
export async function swapExercise(workoutId: string, from: string, to: string): Promise<{ ok: boolean; message: string }> {
  const { supabase, userId } = await requireUser();
  const { data: w } = await supabase.from("workouts").select("*").eq("id", workoutId).maybeSingle<Workout>();
  if (!w || w.status !== "planned" || !w.structure?.exercises?.some((x) => x.name === from)) return { ok: false, message: "That exercise isn't in a planned session any more." };
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const prefs = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);
  if (!alternativesFor(from, prefs.library).includes(to)) return { ok: false, message: `${to} isn't the same movement as ${from}.` };

  const swap = (s: NonNullable<Workout["structure"]>) => ({ ...s, exercises: s.exercises?.map((x) => (x.name === from ? { name: to, sets: x.sets, reps: x.reps, seconds: x.seconds, rest_sec: x.rest_sec } : x)) });
  const { error } = await supabase.from("workouts").update({ structure: swap(w.structure) }).eq("id", w.id);
  if (error) return { ok: false, message: "Couldn't swap that." };

  // Remember it under the movement's usual exercise, so future weeks build with the replacement.
  const m = movementOf(from);
  const base = m ? (prefs.library[m.id]?.[0] ?? MOVEMENTS.find((x) => x.id === m.id)!.options[0].name) : from;
  const subs = { ...prefs.subs, [base]: to };
  await supabase.from("profiles").upsert({ id: userId, plan_prefs: { ...prefs, subs } }, { onConflict: "id" });

  const { data: later } = await supabase.from("workouts").select("id,structure").eq("generated", true).eq("status", "planned").eq("sport", "strength").gte("workout_date", await getToday()).neq("id", w.id).limit(120).returns<Pick<Workout, "id" | "structure">[]>();
  let updated = 0;
  for (const l of later ?? []) {
    if (!l.structure?.exercises?.some((x) => x.name === from)) continue;
    const { error: e2 } = await supabase.from("workouts").update({ structure: swap(l.structure) }).eq("id", l.id);
    if (!e2) updated++;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Swapped ${from} for ${to}.${updated ? ` Updated ${updated} later session${updated === 1 ? "" : "s"} too.` : ""} Remembered for future weeks.` };
}
