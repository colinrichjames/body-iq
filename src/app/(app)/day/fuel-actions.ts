"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { isIsoDate } from "@/lib/dates";
import { dbError } from "@/lib/db-error";
import { syncFoodDay } from "@/lib/food-sync";
import { itemMacros, withQty } from "@/lib/pantry";
import { loadPantry } from "@/lib/pantry-data";
import type { MakeResult } from "../nutrition/pantry/actions";

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Logs the foods of one fuel suggestion to a day. Macros come from the pantry rows, not from the browser. With
 * `deduct`, takes the servings out of the pantry; the result has what undoMake needs to put it all back.
 */
export async function logFuel(input: { day: string; picks: { pantryId: string; servings: number }[]; deduct: boolean }): Promise<MakeResult> {
  const { supabase, userId } = await requireUser();
  const day = isIsoDate(input.day) ? input.day : "";
  const fail = (error: string): MakeResult => ({ error, day, entryIds: [], deductions: [] });
  if (!day) return fail("Pick a date.");
  const picks = (input.picks ?? []).filter((p) => p && typeof p.pantryId === "string" && Number.isFinite(p.servings) && p.servings > 0 && p.servings <= 20).slice(0, 8);
  if (!picks.length) return fail("Nothing to log.");
  const pantry = await loadPantry(supabase);

  const rows = [];
  const used: { p: (typeof pantry)[number]; servings: number }[] = [];
  for (const pk of picks) {
    const p = pantry.find((x) => x.id === pk.pantryId);
    if (!p) return fail("One of those foods is no longer in your pantry.");
    const { m } = itemMacros(p);
    used.push({ p, servings: pk.servings });
    rows.push({ user_id: userId, day, meal: "snack", name: p.name.slice(0, 160), brand: p.brand?.slice(0, 120) || null, amount_label: `${pk.servings} × ${p.serving_label ?? "serving"}`.slice(0, 60), calories: r1(m.calories * pk.servings), protein_g: r1(m.protein_g * pk.servings), carbs_g: r1(m.carbs_g * pk.servings), fat_g: r1(m.fat_g * pk.servings), sodium_mg: null, sugar_g: null, fiber_g: null });
  }
  const { data: ins, error } = await supabase.from("food_entries").insert(rows).select("id");
  if (error) return fail(dbError(error, true));
  await syncFoodDay(supabase, userId, day);

  const deductions: MakeResult["deductions"] = [];
  if (input.deduct) {
    for (const { p, servings } of used) {
      if (deductions.some((d) => d.id === p.id)) continue;
      const total = used.filter((u) => u.p.id === p.id).reduce((n, u) => n + u.servings, 0);
      const next = withQty({ qty: p.qty, status: p.status }, Math.max(0, p.qty - total));
      deductions.push({ id: p.id, qty: p.qty, status: p.status });
      await supabase.from("pantry_items").update({ ...next, updated_at: new Date().toISOString() }).eq("id", p.id);
      void servings;
    }
  }
  revalidatePath("/", "layout");
  return { error: null, day, entryIds: (ins ?? []).map((r) => String(r.id)), deductions };
}
