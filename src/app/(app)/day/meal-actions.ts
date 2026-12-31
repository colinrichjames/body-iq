"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { addDays, isIsoDate, startOfWeek } from "@/lib/dates";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";
import { MEALS, copyWeek, type PlannedMeal } from "@/lib/meal-plan";
import { loadPantry } from "@/lib/pantry-data";
import { optionFor } from "@/lib/pantry";
import type { SavedFood } from "@/lib/meals";
import { getToday } from "@/lib/today";

const refresh = () => revalidatePath("/", "layout");
const s = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").trim().slice(0, max);

function back(formData: FormData, message?: string): never {
  const raw = s(formData.get("back"), 120);
  const path = raw.startsWith("/day") && !raw.startsWith("//") ? raw : "/day/meals";
  redirect(message ? flash(path, message) : path);
}

const servingsOf = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 50 ? Math.round(n * 4) / 4 || 1 : 1;
};

/** Puts a saved meal, recipe or idea on a day. */
export async function addPlannedMeal(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const day = s(formData.get("day"), 10);
  const meal = s(formData.get("meal"), 12);
  const key = s(formData.get("key"), 80);
  if (!isIsoDate(day) || !MEALS.includes(meal as never) || !key) back(formData, "Pick a meal.");
  const [pantry, savedRes] = await Promise.all([loadPantry(supabase), supabase.from("saved_foods").select("id,kind,name,portions,items").returns<SavedFood[]>()]);
  const opt = optionFor(key, savedRes.data ?? [], pantry, await getToday());
  if (!opt) back(formData, "That meal isn't available any more.");
  const { error } = await supabase.from("planned_meals").insert({ user_id: userId, day, meal, source_key: key, name: opt.name.slice(0, 160), servings: servingsOf(formData.get("servings")), prep: formData.get("prep") === "on" });
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData);
}

export async function removePlannedMeal(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("planned_meals").delete().eq("id", s(formData.get("id"), 60));
  refresh();
  back(formData);
}

export async function togglePrep(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("planned_meals").update({ prep: formData.get("prep") !== "1" ? false : true }).eq("id", s(formData.get("id"), 60));
  refresh();
  back(formData);
}

/** Same meal again on another day (leftovers, a repeat). */
export async function repeatMeal(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const day = s(formData.get("day"), 10);
  if (!isIsoDate(day)) back(formData, "Pick a day.");
  const { data: m } = await supabase.from("planned_meals").select("meal,source_key,name,servings").eq("id", s(formData.get("id"), 60)).maybeSingle();
  if (!m) back(formData, "That meal is gone.");
  const { error } = await supabase.from("planned_meals").insert({ user_id: userId, day, meal: m.meal, source_key: m.source_key, name: m.name, servings: m.servings, prep: false });
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData, "Repeated.");
}

export async function setPrepDay(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const week = s(formData.get("week"), 10);
  const day = s(formData.get("day"), 10);
  if (!isIsoDate(week) || !isIsoDate(day)) back(formData);
  const w = startOfWeek(week);
  if (day < w || day > addDays(w, 6)) back(formData, "Pick a day in this week.");
  const { error } = await supabase.from("prep_plans").upsert({ user_id: userId, week_start: w, prep_day: day }, { onConflict: "user_id,week_start" });
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData, "Prep day set.");
}

/** Next week gets last week's meals, only when next week has none. The page asks first. */
export async function copyLastWeekMeals(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const week = s(formData.get("week"), 10);
  if (!isIsoDate(week)) back(formData);
  const target = startOfWeek(week);
  const prev = addDays(target, -7);
  const sel = "id,day,meal,source_key,name,servings,prep";
  const [from, to] = await Promise.all([
    supabase.from("planned_meals").select(sel).gte("day", prev).lte("day", addDays(prev, 6)),
    supabase.from("planned_meals").select(sel).gte("day", target).lte("day", addDays(target, 6)),
  ]);
  const toPm = (r: Record<string, unknown>): PlannedMeal => ({ id: String(r.id), day: String(r.day), meal: r.meal as PlannedMeal["meal"], key: String(r.source_key), name: String(r.name), servings: Number(r.servings), prep: Boolean(r.prep) });
  const rows = copyWeek((from.data ?? []).map(toPm), addDays, (to.data ?? []).map(toPm));
  if (!rows.length) back(formData, (to.data ?? []).length ? "Next week already has meals, so nothing was copied." : "Last week has no meals to copy.");
  const { error } = await supabase.from("planned_meals").insert(rows.map((r) => ({ user_id: userId, day: r.day, meal: r.meal, source_key: r.key, name: r.name, servings: r.servings, prep: r.prep })));
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData, `Copied ${rows.length} meals.`);
}
