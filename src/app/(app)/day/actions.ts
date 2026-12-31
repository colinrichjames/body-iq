"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isIsoDate } from "@/lib/dates";
import { dbError } from "@/lib/db-error";
import { flash } from "@/lib/flash";
import { fromMin, isMode, isTime, sanitizeWorkDay, toMin, type WorkDay } from "@/lib/day-plan";

const refresh = () => revalidatePath("/", "layout");
const s = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").trim().slice(0, max);

/** Back to where the form was: only our own /day pages. */
function back(formData: FormData, message?: string): never {
  const raw = s(formData.get("back"), 120);
  const path = raw.startsWith("/day") && !raw.startsWith("//") ? raw : "/day";
  redirect(message ? flash(path, message) : path);
}

function dayFromForm(formData: FormData, key = ""): WorkDay | null {
  const mode = formData.get(`${key}mode`);
  if (!isMode(mode)) return null;
  const t = (n: string) => {
    const v = s(formData.get(`${key}${n}`), 8);
    return isTime(v) ? v.slice(0, 5) : null;
  };
  const start = t("start");
  const end = t("end");
  if (mode !== "off" && start && end && toMin(end) <= toMin(start)) return null;
  return sanitizeWorkDay({ mode, start: start ?? undefined, end: end ?? undefined, commute: Number(formData.get(`${key}commute`) ?? 0) });
}

/** The default week: one row of mode, hours and commute per weekday (Monday = 0). */
export async function saveWorkPattern(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const pattern: Record<string, WorkDay> = {};
  for (let i = 0; i < 7; i++) {
    const d = dayFromForm(formData, `d${i}_`);
    if (!d && formData.get(`d${i}_mode`) && formData.get(`d${i}_mode`) !== "none") redirect(flash("/day/work", "Check the work hours: the end has to be after the start."));
    if (d) pattern[String(i)] = d;
  }
  const { error } = await supabase.from("profiles").upsert({ id: userId, work_pattern: pattern }, { onConflict: "id" });
  if (error) redirect(flash("/day/work", dbError(error, true)));
  refresh();
  redirect(flash("/day/work", "Default week saved. Any day you've changed on its own stays as you set it."));
}

/** One day's own setting, replacing the default for that date. */
export async function setWorkDay(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const day = s(formData.get("day"), 10);
  if (!isIsoDate(day)) back(formData);
  if (formData.get("reset")) {
    await supabase.from("work_days").delete().eq("user_id", userId).eq("day", day);
    refresh();
    back(formData, "Back to your default for that day.");
  }
  const d = dayFromForm(formData);
  if (!d) back(formData, "Check the work hours: the end has to be after the start.");
  const { error } = await supabase.from("work_days").upsert({ user_id: userId, day, mode: d.mode, work_start: d.start, work_end: d.end, commute_min: d.commute }, { onConflict: "user_id,day" });
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData, "Work day saved.");
}

/** Set, nudge or clear a session's start time. */
export async function setWorkoutTime(formData: FormData) {
  const { supabase } = await requireUser();
  const id = s(formData.get("id"), 60);
  const nudge = Number(formData.get("nudge") ?? 0);
  let time: string | null;
  if (nudge) {
    const { data } = await supabase.from("workouts").select("start_time").eq("id", id).maybeSingle<{ start_time: string | null }>();
    if (!data?.start_time) back(formData);
    const next = toMin(data.start_time) + nudge;
    if (next < 0 || next >= 24 * 60) back(formData, "That time is outside the day.");
    time = fromMin(next);
  } else {
    const v = s(formData.get("start_time"), 8);
    time = isTime(v) ? v.slice(0, 5) : null;
  }
  const { error } = await supabase.from("workouts").update({ start_time: time }).eq("id", id);
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData);
}

/** Two sessions trade start times. */
export async function swapWorkoutTimes(formData: FormData) {
  const { supabase } = await requireUser();
  const a = s(formData.get("a"), 60);
  const b = s(formData.get("b"), 60);
  const { data } = await supabase.from("workouts").select("id,start_time").in("id", [a, b]).returns<{ id: string; start_time: string | null }[]>();
  const x = data?.find((r) => r.id === a);
  const y = data?.find((r) => r.id === b);
  if (!x || !y) back(formData);
  await supabase.from("workouts").update({ start_time: y.start_time }).eq("id", a);
  await supabase.from("workouts").update({ start_time: x.start_time }).eq("id", b);
  refresh();
  back(formData, "Swapped.");
}

/** Move a session to another day (its time stays). */
export async function moveToDay(formData: FormData) {
  const { supabase } = await requireUser();
  const id = s(formData.get("id"), 60);
  const date = s(formData.get("date"), 10);
  if (!isIsoDate(date)) back(formData, "Pick a date.");
  const { error } = await supabase.from("workouts").update({ workout_date: date }).eq("id", id);
  if (error) back(formData, dbError(error, true));
  refresh();
  back(formData, "Moved.");
}

export async function skipWorkout(formData: FormData) {
  const { supabase } = await requireUser();
  const id = s(formData.get("id"), 60);
  await supabase.from("workouts").update({ status: "skipped", progress: null, completed_at: null }).eq("id", id).eq("status", "planned");
  refresh();
  back(formData, "Marked skipped.");
}

/** Apply a move suggestion: the same move as above, from the suggestion. */
export async function applySuggestion(formData: FormData) {
  return moveToDay(formData);
}

export async function dismissSuggestion(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const key = s(formData.get("key"), 80);
  if (!/^[0-9a-f-]{36}:\d{4}-\d{2}-\d{2}$/.test(key)) back(formData);
  const { data } = await supabase.from("profiles").select("dismissed_moves").eq("id", userId).maybeSingle<{ dismissed_moves: string[] | null }>();
  const next = [...new Set([...(data?.dismissed_moves ?? []), key])].slice(-100);
  await supabase.from("profiles").upsert({ id: userId, dismissed_moves: next }, { onConflict: "id" });
  refresh();
  back(formData, "Dismissed.");
}
