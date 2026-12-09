"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";
import { sanitizeSeasonPrefs, type SeasonPrefs } from "@/lib/season";
import { routeAfterChange } from "@/lib/season-flow";
import { getToday } from "@/lib/today";
import { parsePinned } from "@/lib/pinned-plan";
import { PIN_DISCIPLINES, type Pins } from "@/lib/template-fill";
import { templateFromForm } from "@/lib/week-template";
import { parseLibrary } from "@/lib/exercise-catalog";
import { colinSetup } from "@/lib/season-setup";

/** Reads the saved plan preferences, applies a change to one part, and saves the whole set back. */
async function patchPrefs(supabase: SupabaseClient, userId: string, patch: (p: SeasonPrefs) => Partial<SeasonPrefs>, back: string) {
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const current = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);
  const next = sanitizeSeasonPrefs({ ...current, ...patch(current) });
  const { error } = await supabase.from("profiles").upsert({ id: userId, plan_prefs: next }, { onConflict: "id" });
  if (error) redirect(flash(back, `Couldn't save. ${dbError(error)}`));
  revalidatePath("/", "layout");
  return next;
}

/** Saves the weekly template, then previews the regenerated plan (or applies it with Undo if you chose auto). */
export async function saveTemplate(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const template = templateFromForm(formData);
  if (!template) redirect(`/settings/plan/template?error=${encodeURIComponent("Put at least one session in the week. Nothing was saved.")}`);
  await patchPrefs(supabase, userId, () => ({ template }), "/settings/plan/template");
  redirect(await routeAfterChange(supabase, userId, await getToday(), "prefs", flash("/settings/plan/template", "Saved.")));
}

/** Loads the Push / Pull / Legs preset into the editor without saving anything yet. */
export async function loadPreset() {
  await requireUser();
  redirect("/settings/plan/template?preset=ppl");
}

export async function clearTemplate() {
  const { supabase, userId } = await requireUser();
  await patchPrefs(supabase, userId, () => ({ template: null }), "/settings/plan/template");
  redirect(await routeAfterChange(supabase, userId, await getToday(), "prefs", flash("/settings/plan/template", "Template turned off. The plan builds its own weeks again.")));
}

/** Saves the athlete's exercises per movement and their pinned plans. */
export async function saveLibrary(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const library = parseLibrary(formData);
  const pins: Pins = {};
  for (const d of PIN_DISCIPLINES) {
    const text = String(formData.get(`pin_${d}`) ?? "");
    const name = String(formData.get(`pin_${d}_name`) ?? "").trim();
    const sessions = parsePinned(d, text);
    if (sessions.length) pins[d] = { name: name || `My ${d} plan`, sessions };
  }
  await patchPrefs(supabase, userId, () => ({ library, pins }), "/settings/plan/library");
  redirect(await routeAfterChange(supabase, userId, await getToday(), "prefs", flash("/settings/plan/library", "Saved.")));
}

/** Saves where you train so the weather check knows which forecast to read. */
export async function saveLocation(lat: number, lon: number, label: string): Promise<{ ok: boolean; message: string }> {
  const { supabase, userId } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const current = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);
  const next = sanitizeSeasonPrefs({ ...current, weather: { lat, lon, label } });
  if (!next.weather) return { ok: false, message: "That location isn't valid." };
  const { error } = await supabase.from("profiles").upsert({ id: userId, plan_prefs: next }, { onConflict: "id" });
  if (error) return { ok: false, message: `Couldn't save. ${dbError(error)}` };
  revalidatePath("/", "layout");
  return { ok: true, message: `Weather checks will use ${next.weather.label}.` };
}


/** Saves Colin's season setup (phase blocks, the three weekly templates, work/pool/recovery rules, fuel) and previews the plan. Everything else in his preferences stays. */
export async function loadSeasonSetup() {
  const { supabase, userId } = await requireUser();
  await patchPrefs(supabase, userId, () => colinSetup(), "/settings/plan");
  redirect(await routeAfterChange(supabase, userId, await getToday(), "prefs", flash("/settings/plan", "Season setup saved.")));
}
