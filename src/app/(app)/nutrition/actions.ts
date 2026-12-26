"use server";

import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isIsoDate } from "@/lib/dates";
import { syncFoodDay } from "@/lib/food-sync";
import { dbError } from "@/lib/db-error";
import { macroCalories, scaleMacros } from "@/lib/targets";
import type { Profile } from "@/lib/types";

function targetOrNull(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n < 20000 ? Math.round(n) : null;
}

export async function saveTargets(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .upsert({
      id: userId,
      protein_target_g: targetOrNull(formData.get("protein_target_g")),
      carbs_target_g: targetOrNull(formData.get("carbs_target_g")),
      fat_target_g: targetOrNull(formData.get("fat_target_g")),
      rest_calorie_target: targetOrNull(formData.get("rest_calorie_target")),
      rest_protein_g: targetOrNull(formData.get("rest_protein_g")),
      rest_carbs_g: targetOrNull(formData.get("rest_carbs_g")),
      rest_fat_g: targetOrNull(formData.get("rest_fat_g")),
    }, { onConflict: "id" });
  if (error) redirect(`/nutrition?error=${encodeURIComponent("Couldn't save your targets. Try again.")}`);
  revalidatePath("/", "layout");
  redirect(flash("/nutrition", "Targets saved."));
}

function macro(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 20000 ? n : null;
}

/**
 * Quick add: a day total typed by hand. It goes into the food log as one "Quick add" entry (Other), replacing an earlier
 * quick add for that day. Foods you logged stay, and the day's totals are the sum of everything.
 */
export async function quickAdd(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const day = String(formData.get("day") ?? "");
  const calories = macro(formData.get("calories"));
  if (!isIsoDate(day) || calories === null || calories <= 0) {
    redirect(`/nutrition?error=${encodeURIComponent("Enter a date and calories.")}`);
  }
  const { data: old } = await supabase.from("food_entries").select("calories").eq("day", day).eq("source", "manual");
  const oldCal = (old ?? []).reduce((a, r) => a + Number(r.calories), 0);
  await supabase.from("food_entries").delete().eq("day", day).eq("source", "manual");
  const { error } = await supabase.from("food_entries").insert({
    user_id: userId,
    day,
    meal: "other",
    name: "Quick add (day total)",
    amount_label: "whole day",
    calories,
    protein_g: macro(formData.get("protein_g")) ?? 0,
    carbs_g: macro(formData.get("carbs_g")) ?? 0,
    fat_g: macro(formData.get("fat_g")) ?? 0,
    source: "manual",
  });
  if (error) redirect(`/nutrition?error=${encodeURIComponent(dbError(error, true))}`);
  await syncFoodDay(supabase, userId, day);
  revalidatePath("/", "layout");
  redirect(flash(`/nutrition/log?d=${day}`, (old ?? []).length > 0 ? `Quick add replaced: ${Math.round(oldCal)} → ${Math.round(calories)} cal.` : "Added to your food log."));
}

/** Planned calories: the one goal, edited from the Fuel header or Settings. Macros follow it. */
export async function savePlannedCalories(formData: FormData) {
  const back = formData.get("return_to") === "/settings" ? "/settings" : "/nutrition";
  const fail = (m: string) => redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(m)}`);
  const raw = String(formData.get("planned_calories") ?? "").replace(/,/g, "").trim();
  const planned = Number(raw);
  if (!raw || !Number.isFinite(planned) || planned < 800 || planned > 10000) return fail("Planned calories must be a number between 800 and 10,000.");
  const next = Math.round(planned);
  const lock = formData.get("protein_locked") === "on";
  const over = formData.get("allow_over_plan") === "on";

  const { supabase, userId } = await requireUser();
  const { data: p } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>();
  const patch: Record<string, string | number | boolean | null> = { id: userId, calorie_target: next, protein_locked: lock, allow_over_plan: over };

  // Macros follow the new total: the training-day set to the new plan, the rest-day set by the same ratio.
  const rescale = (pr: number | null, ca: number | null, fa: number | null, newCal: number, keys: [string, string, string]) => {
    if (pr === null || ca === null || fa === null) return false;
    const m = scaleMacros({ protein: pr, carbs: ca, fat: fa }, newCal, lock);
    patch[keys[0]] = m.protein;
    patch[keys[1]] = m.carbs;
    patch[keys[2]] = m.fat;
    return true;
  };
  const before = p?.calorie_target ?? macroCalories(p?.protein_target_g ?? null, p?.carbs_target_g ?? null, p?.fat_target_g ?? null);
  let scaled = rescale(p?.protein_target_g ?? null, p?.carbs_target_g ?? null, p?.fat_target_g ?? null, next, ["protein_target_g", "carbs_target_g", "fat_target_g"]);
  if (before && p?.rest_calorie_target) {
    const restCal = Math.round((p.rest_calorie_target * next) / before);
    patch.rest_calorie_target = restCal;
    scaled = rescale(p.rest_protein_g, p.rest_carbs_g, p.rest_fat_g, restCal, ["rest_protein_g", "rest_carbs_g", "rest_fat_g"]) || scaled;
  }
  const { error } = await supabase.from("profiles").upsert(patch, { onConflict: "id" });
  if (error) return fail("Couldn't save your planned calories. Try again.");
  revalidatePath("/", "layout");
  redirect(flash(back, `Planned calories saved: ${next.toLocaleString("en-US")}.${scaled ? " Macros rescaled to match." : ""}`));
}
