"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { flash } from "@/lib/flash";
import { getToday } from "@/lib/today";
import { parseCheckin, parseCheckinMore } from "@/lib/checkin";
import { dbError } from "@/lib/db-error";

const BACK = new Set(["/dashboard", "/recovery", "/profile"]);

/** Saves today's check-in (one per day; saving again replaces it). */
export async function saveCheckin(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const from = String(formData.get("from") ?? "/recovery");
  const back = BACK.has(from) ? from : "/recovery";
  const parsed = parseCheckin({ sleep: formData.get("sleep_hours"), soreness: formData.get("soreness"), energy: formData.get("energy") });
  const more = parseCheckinMore(formData);
  if ("error" in more) redirect(flash(back, more.error));
  // The extra answers alone are enough to save a check-in.
  const basic = "error" in parsed ? (more.any ? { value: { sleep_hours: null, soreness: null, energy: null } } : parsed) : parsed;
  if ("error" in basic) redirect(flash(back, basic.error));
  const day = await getToday();
  const { weight_lb, ...extra } = more.value;
  const { error } = await supabase.from("recovery_checkins").upsert({ user_id: userId, day, ...basic.value, ...extra, updated_at: new Date().toISOString() }, { onConflict: "user_id,day" });
  if (error) redirect(flash(back, `Couldn't save your check-in. ${dbError(error)}`));
  if (weight_lb !== null) await supabase.from("weigh_ins").upsert({ user_id: userId, day, weight_lb, updated_at: new Date().toISOString() }, { onConflict: "user_id,day" });
  revalidatePath("/", "layout");
  redirect(flash(back, "Check-in saved."));
}

/** Removes today's check-in. */
export async function clearCheckin(formData: FormData) {
  const { supabase } = await requireUser();
  const from = String(formData.get("from") ?? "/recovery");
  const back = BACK.has(from) ? from : "/recovery";
  const { error } = await supabase.from("recovery_checkins").delete().eq("day", await getToday());
  if (error) redirect(flash(back, `Couldn't remove it. ${dbError(error)}`));
  revalidatePath("/", "layout");
  redirect(flash(back, "Check-in removed."));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^adj:\d{4}-\d{2}-\d{2}:(proceed|trim|swap|skip|fuel|bed):[0-9a-f-]*$/i;

/** Trims a planned session to three quarters of its length (never under 20 minutes). Only when the athlete taps Apply. */
export async function trimWorkout(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(flash("/recovery", "Pick a session."));
  const { data: w } = await supabase.from("workouts").select("planned_duration_min,status").eq("id", id).maybeSingle<{ planned_duration_min: number | null; status: string }>();
  if (!w || w.status !== "planned" || !w.planned_duration_min) redirect(flash("/recovery", "That session can't be trimmed."));
  const next = Math.max(20, Math.round((w.planned_duration_min * 0.75) / 5) * 5);
  const { error } = await supabase.from("workouts").update({ planned_duration_min: next }).eq("id", id).eq("status", "planned");
  if (error) redirect(flash("/recovery", `Couldn't trim it. ${dbError(error)}`));
  revalidatePath("/", "layout");
  redirect(flash("/recovery", `Trimmed to ${next} min.`));
}

/** Dismisses a suggestion for the day. It stays dismissed. */
export async function dismissAdjustment(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const key = String(formData.get("key") ?? "");
  if (!KEY.test(key)) redirect("/recovery");
  const { data } = await supabase.from("profiles").select("dismissed_moves").eq("id", userId).maybeSingle<{ dismissed_moves: string[] | null }>();
  const cur = data?.dismissed_moves ?? [];
  if (!cur.includes(key)) await supabase.from("profiles").update({ dismissed_moves: [...cur, key].slice(-100) }).eq("id", userId);
  revalidatePath("/", "layout");
  redirect("/recovery");
}

/** Skip a planned session (a fever, say). Only when the athlete taps Apply. */
export async function skipForRecovery(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(flash("/recovery", "Pick a session."));
  const { error } = await supabase.from("workouts").update({ status: "skipped", progress: null, completed_at: null }).eq("id", id).eq("status", "planned");
  if (error) redirect(flash("/recovery", `Couldn't skip it. ${dbError(error)}`));
  revalidatePath("/", "layout");
  redirect(flash("/recovery", "Marked skipped. Rest up."));
}

/** Move a planned session to tomorrow. Only when the athlete taps Apply. */
export async function moveToTomorrow(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const date = String(formData.get("date") ?? "");
  if (!UUID.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) redirect(flash("/recovery", "Pick a session."));
  const { error } = await supabase.from("workouts").update({ workout_date: date }).eq("id", id).eq("status", "planned");
  if (error) redirect(flash("/recovery", `Couldn't move it. ${dbError(error)}`));
  revalidatePath("/", "layout");
  redirect(flash("/recovery", "Moved to tomorrow."));
}
