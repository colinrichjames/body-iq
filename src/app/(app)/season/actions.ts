"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";
import { sanitizeSeasonPrefs, splitFromForm } from "@/lib/season";
import { applySeason, diffSeason, loadSeasonContext, proposeSeason } from "@/lib/season-data";
import { routeAfterChange } from "@/lib/season-flow";
import { getToday } from "@/lib/today";
import { withUndo } from "@/lib/trash";

/** Applies the previewed plan. The plan is rebuilt from current races and preferences, so what is saved always matches the preview rules. */
export async function confirmSeason() {
  const { supabase, userId } = await requireUser();
  const ctx = await loadSeasonContext(supabase, userId, await getToday());
  const plan = proposeSeason(ctx);
  const diff = diffSeason(ctx, plan);
  const res = await applySeason(supabase, userId, ctx, plan);
  revalidatePath("/", "layout");
  if (res.error) redirect(flash("/season/preview", res.error));
  const msg = plan.offSeason ? "Season plan cleared. You're in the off-season." : `Season plan updated: ${diff.added} added, ${diff.moved} moved, ${diff.removed} removed.`;
  redirect(withUndo(flash("/workouts", msg), res.undo, "Season plan"));
}

/** Cancel the preview. A preference change is put back to what the active plan was built with; a race change stays saved. */
export async function cancelSeason(formData: FormData) {
  const { supabase, userId } = await requireUser();
  if (formData.get("why") === "prefs") {
    const ctx = await loadSeasonContext(supabase, userId, await getToday());
    if (ctx.planPrefs) await supabase.from("profiles").upsert({ id: userId, plan_prefs: ctx.planPrefs }, { onConflict: "id" });
    revalidatePath("/", "layout");
    redirect(flash("/settings/plan", "Cancelled. Your plan and preferences are unchanged."));
  }
  redirect(flash("/workouts", "Not applied. Your plan still reflects your earlier races."));
}

const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? undefined : Number(v));

/** Saves plan preferences, then previews (or, if you chose auto, applies with Undo) the regenerated plan. */
export async function savePlanPreferences(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const picked = splitFromForm(formData.get("split"), { push: num(formData.get("split_push")), pull: num(formData.get("split_pull")), legs: num(formData.get("split_legs")) });
  if ("error" in picked) redirect(`/settings/plan?error=${encodeURIComponent(picked.error)}`);
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const current = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);
  const prefs = sanitizeSeasonPrefs({
    // The template, pinned plans, exercise library, remembered swaps and weather location have their own screens.
    template: current.template,
    pins: current.pins,
    library: current.library,
    subs: current.subs,
    weather: current.weather,
    blocks: current.blocks,
    templateBuild: current.templateBuild,
    templateTaper: current.templateTaper,
    noCardio: current.noCardio,
    swimDays: current.swimDays,
    afterWork: current.afterWork,
    fuel: current.fuel,
    days: formData.getAll("day"),
    restDays: formData.getAll("rest"),
    poolDays: formData.getAll("pool"),
    maxHours: num(formData.get("max_hours")),
    sessionsPerWeek: num(formData.get("sessions")),
    longDay: num(formData.get("long_day")),
    emphasis: num(formData.get("emphasis")),
    maintainStrength: formData.get("maintain_strength") === "on",
    twoADays: formData.get("two_a_days") === "on",
    deloadEvery: num(formData.get("deload")),
    missed: formData.get("missed"),
    rebuild: formData.get("rebuild"),
    split: picked.split,
  });
  const { error } = await supabase.from("profiles").upsert({ id: userId, plan_prefs: prefs }, { onConflict: "id" });
  if (error) redirect(flash("/settings/plan", `Couldn't save. ${dbError(error)}`));
  revalidatePath("/", "layout");
  redirect(await routeAfterChange(supabase, userId, await getToday(), "prefs", flash("/settings/plan", "Saved.")));
}
