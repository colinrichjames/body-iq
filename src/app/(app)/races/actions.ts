"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { flash } from "@/lib/flash";
import { toTrash, withUndo } from "@/lib/trash";
import { isIsoDate } from "@/lib/dates";
import { parseDuration } from "@/lib/hyrox";
import { RACE_TYPES } from "@/lib/plan";
import { routeAfterChange } from "@/lib/season-flow";
import { affectsPlan, raceChanges, type RaceFields } from "@/lib/race-edit";
import { getToday } from "@/lib/today";
import type { Race, RaceType } from "@/lib/types";
import { dbError } from "@/lib/db-error";

function fail(message: string): never {
  redirect(`/races?error=${encodeURIComponent(message)}`);
}

/** Reads and validates the race form. Shared by add and edit. Failures go back to `back` with a message. */
function parseRace(formData: FormData, back: string): RaceFields {
  const bail = (m: string): never => redirect(`${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(m)}`);
  const name = String(formData.get("name") ?? "").trim();
  const type = String(formData.get("race_type") ?? "");
  const date = String(formData.get("race_date") ?? "");
  const priority = String(formData.get("priority") ?? "A");
  const goalRaw = String(formData.get("goal_time") ?? "").trim();
  const goalSec = goalRaw ? parseDuration(goalRaw) : null;
  if (goalRaw && goalSec === null) bail("Goal time should look like 1:20:00 or 80 (minutes).");
  if (!name) bail("Give the race a name.");
  if (!RACE_TYPES.some((t) => t.value === type)) bail("Pick a race type.");
  if (!isIsoDate(date)) bail("Pick the race date.");
  return {
    name,
    race_type: type as RaceType,
    race_date: date,
    location: String(formData.get("location") ?? "").trim() || null,
    goal: String(formData.get("goal") ?? "").trim() || null,
    priority: (["A", "B", "C"].includes(priority) ? priority : "B") as Race["priority"],
    goal_time_sec: goalSec,
  };
}

export async function addRace(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const fields = parseRace(formData, "/races");

  const { data, error } = await supabase
    .from("races")
    .insert({ user_id: userId, ...fields })
    .select("*")
    .single<Race>();
  if (error || !data) fail(error?.message ?? "Could not save the race.");

  revalidatePath("/", "layout");
  const to = await routeAfterChange(supabase, userId, await getToday(), "race", flash("/races", "Race added to your season."));
  redirect(to);
}

/**
 * Edit a race after creating it. Moving the date, type or priority offers a plan rebuild (on by default). Completed
 * sessions and your own sessions are never touched. Without a rebuild, generated sessions that would fall after a
 * new, earlier race day are removed so nothing is planned past the race.
 */
export async function updateRace(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const back = `/races/${id}/edit`;
  const { data: before } = await supabase.from("races").select("*").eq("id", id).maybeSingle<Race>();
  if (!before) fail("Race not found.");
  const fields = parseRace(formData, back);
  const changes = raceChanges(before, fields);
  if (changes.length === 0) redirect(flash(`/races/${id}`, "No changes to save."));

  const { error } = await supabase.from("races").update(fields).eq("id", id);
  if (error) redirect(`${back}?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/", "layout");
  const saved = flash(`/races/${id}`, `Saved. ${changes.map((c) => c.text).join("; ")}.`);
  redirect(affectsPlan(changes) ? await routeAfterChange(supabase, userId, await getToday(), "race", saved) : saved);
}

export async function deleteRace(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const { data: race } = await supabase.from("races").select("*").eq("id", id).maybeSingle<Race>();
  const undo = race ? await toTrash(supabase, userId, "race", race.name, { race, workouts: [] }) : null;
  const { error } = await supabase.from("races").delete().eq("id", id);
  if (error) {
    console.error("deleteRace failed", error.message);
    redirect(flash("/races", "Couldn't delete the race. Please try again."));
  }
  revalidatePath("/", "layout");
  // Its sessions belong to the season plan, which is rebuilt (with a preview) rather than patched here.
  redirect(withUndo(await routeAfterChange(supabase, userId, await getToday(), "race", "/races"), undo, race?.name ?? "Race"));
}

export async function addBenchmark(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const raceId = String(formData.get("race_id") ?? "");
  const station = String(formData.get("station") ?? "");
  const sec = parseDuration(String(formData.get("time") ?? ""));
  const date = String(formData.get("effort_date") ?? "");
  const back = (m: string) => redirect(`/races/${raceId}?error=${encodeURIComponent(m)}`);
  if (!sec) back("Enter a time like 4:45 (mm:ss).");
  if (!isIsoDate(date)) back("Pick a date.");
  const { error } = await supabase.from("hyrox_benchmarks").insert({
    user_id: userId,
    station,
    effort_date: date,
    time_sec: sec,
    notes: String(formData.get("notes") ?? "").trim() || null,
  });
  if (error) back(dbError(error, true));
  revalidatePath("/", "layout");
  redirect(flash(`/races/${raceId}`, "Benchmark saved."));
}

export async function deleteBenchmark(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const raceId = String(formData.get("race_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const { data: benchmark } = await supabase.from("hyrox_benchmarks").select("*").eq("id", id).maybeSingle<{ station: string }>();
  const undo = benchmark ? await toTrash(supabase, userId, "benchmark", `${benchmark.station} benchmark`, { benchmark, race_id: raceId }) : null;
  await supabase.from("hyrox_benchmarks").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect(withUndo(`/races/${raceId}`, undo, benchmark ? `${benchmark.station} benchmark` : "Benchmark"));
}

export type PlanCsvRow = {
  date: string;
  sport: string;
  title: string;
  duration_min: number | null;
  description: string;
};

const SPORTS = ["strength", "run", "bike", "swim", "hyrox", "mobility", "other"];

export async function importPlanRows(raceId: string, rows: PlanCsvRow[]): Promise<{ error: string | null; count: number }> {
  const { supabase, userId } = await requireUser();
  const { data: race } = await supabase.from("races").select("id").eq("id", raceId).maybeSingle();
  if (!race) return { error: "Race not found.", count: 0 };
  const clean = rows
    .filter((r) => isIsoDate(r.date) && r.title.trim())
    .slice(0, 800)
    .map((r) => ({
      user_id: userId,
      race_id: raceId,
      workout_date: r.date,
      sport: SPORTS.includes(r.sport) ? r.sport : "other",
      title: r.title.trim().slice(0, 200),
      description: r.description.trim().slice(0, 2000) || null,
      planned_duration_min: r.duration_min && r.duration_min > 0 ? Math.round(r.duration_min) : null,
      generated: false,
      status: "planned",
    }));
  if (clean.length === 0) return { error: "No valid rows (need date as YYYY-MM-DD and a title).", count: 0 };
  const { error } = await supabase.from("workouts").insert(clean);
  if (error) return { error: dbError(error, true), count: 0 };
  revalidatePath("/", "layout");
  return { error: null, count: clean.length };
}
