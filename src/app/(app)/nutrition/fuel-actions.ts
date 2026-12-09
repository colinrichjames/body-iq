"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { flash } from "@/lib/flash";
import { sanitizeFuel } from "@/lib/fuel-plan";

/** Applies the check-in's proposed cut (0-300 kcal off Rest and Light days). The setup's floor and phase rules are enforced when the proposal is made, and the amount is clamped again here. */
export async function applyFuelCut(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const kcal = Math.max(0, Math.min(300, Math.round(Number(formData.get("cut")) / 25) * 25));
  const { data: prof } = await supabase.from("profiles").select("plan_prefs").eq("id", userId).maybeSingle<{ plan_prefs: Record<string, unknown> | null }>();
  const fuel = sanitizeFuel(prof?.plan_prefs?.fuel);
  if (!fuel) redirect(flash("/nutrition", "No fuel setup saved."));
  const { error } = await supabase.from("profiles").update({ plan_prefs: { ...prof!.plan_prefs, fuel: { ...fuel, cutKcal: kcal } } }).eq("id", userId);
  if (error) redirect(flash("/nutrition", "Couldn't save the change."));
  revalidatePath("/", "layout");
  redirect(flash("/nutrition", kcal ? `Rest and Light days now run ${kcal} kcal under baseline.` : "Back to baseline fuel on every day."));
}
