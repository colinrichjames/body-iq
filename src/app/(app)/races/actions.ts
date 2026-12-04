"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { flash } from "@/lib/flash";
import { toTrash, withUndo } from "@/lib/trash";
import { addDays, formatDay, isIsoDate } from "@/lib/dates";
import { parseDuration } from "@/lib/hyrox";
import { findDoubleBookings, generatePlan, RACE_TYPES, type OtherRace } from "@/lib/plan";
import { prefsFromForm, sanitizePrefs } from "@/lib/plan-prefs";
import { comparePlans, planSummary, type PlanResult } from "@/lib/plan-summary";
import { affectsPlan, raceChanges, type RaceFields } from "@/lib/race-edit";
import { getToday } from "@/lib/today";
import type { Race, RaceType } from "@/lib/types";
import { dbError } from "@/lib/db-error";

function fail(message: string): never {
  redirect(`/races?error=${encodeURIComponent(message)}`);
}

/**
 * Replaces this race's not-yet-done generated workouts from today on with a fresh plan. The new plan is built first;
 * only then are the old sessions taken out, copied to the trash so Undo can put them back. If anything fails after
 * that, the old sessions are restored on the spot, so a rebuild never leaves a plan with holes.
 */
async function applyPlan(race: Race): Promise<PlanResult> {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  if (race.race_date < today) fail("That race date has already passed.");

  const { data: old } = await supabase
    .from("workouts")
    .select("*")
    .eq("race_id", race.id)
    .eq("generated", true)
    .eq("status", "planned")
    .gte("workout_date", today);
  const oldRows = old ?? [];
  const oldIds = new Set(oldRows.map((w) => w.id as string));

  // Don't pile onto days where the user already has something (their own sessions or another plan). The exception is
  // a plan for a LATER race: the sooner race wins, so those not-yet-done sessions give way (and go to the trash for Undo).
  const { data: existing } = await supabase
    .from("workouts")
    .select("*")
    .gte("workout_date", today)
    .lte("workout_date", race.race_date);
  const otherIds = [...new Set((existing ?? []).filter((w) => w.generated && w.race_id && w.race_id !== race.id).map((w) => w.race_id as string))];
  const { data: otherPlans } = otherIds.length ? await supabase.from("races").select("id,race_date").in("id", otherIds) : { data: [] as { id: string; race_date: string }[] };
  const laterRaces = new Set((otherPlans ?? []).filter((r) => r.race_date > race.race_date).map((r) => r.id as string));
  const yields = (w: { generated?: boolean; race_id?: string | null; status?: string }) => !!w.generated && w.status === "planned" && !!w.race_id && laterRaces.has(w.race_id);
  const blocking = (existing ?? []).filter((w) => !oldIds.has(w.id as string) && !yields(w));
  const taken = new Set(blocking.map((w) => w.workout_date as string));
  const yielding = (existing ?? []).filter((w) => !oldIds.has(w.id as string) && yields(w));

  const [{ data: prof }, { data: others }] = await Promise.all([
    supabase.from("profiles").select("training_prefs").eq("id", userId).maybeSingle<{ training_prefs: unknown }>(),
    supabase.from("races").select("name,race_date,priority").neq("id", race.id).gte("race_date", today).returns<{ name: string; race_date: string; priority: "A" | "B" | "C" }[]>(),
  ]);
  const otherRaces: OtherRace[] = (others ?? []).map((o) => ({ name: o.name, date: o.race_date, priority: o.priority }));

  // Build the plan before touching anything. A failure here leaves the existing plan exactly as it was.
  let planned;
  try {
    planned = generatePlan({
      raceType: race.race_type,
      raceName: race.name,
      raceDate: race.race_date,
      startDate: today,
      priority: race.priority,
      prefs: sanitizePrefs(prof?.training_prefs),
      others: otherRaces,
    });
  } catch (e) {
    fail(e instanceof Error ? e.message : "Could not generate a plan.");
  }

  // Self-check: the generator keeps to one session a day (a triathlon brick aside). Never save a stacked plan unnoticed.
  const stacked = findDoubleBookings(planned);
  if (stacked.length) console.error("plan has double-booked days", race.id, stacked.slice(0, 5));

  const kept = planned.filter((w) => !taken.has(w.workout_date));
  const skippedDays = new Set(planned.filter((w) => taken.has(w.workout_date)).map((w) => w.workout_date)).size;
  const rows = kept.map((w) => ({ ...w, user_id: userId, race_id: race.id, generated: true, status: "planned" }));

  // Sessions of a later race's plan on days this plan now needs give way.
  const keptDates = new Set(kept.map((w) => w.workout_date));
  const displaced = yielding.filter((w) => keptDates.has(w.workout_date as string));
  const gone = [...oldRows, ...displaced];
  const goneIds = [...new Set(gone.map((w) => w.id as string))];

  // Keep a copy of what is about to go, then swap.
  const undo = gone.length ? await toTrash(supabase, userId, "plan_sessions", `${race.name}: ${gone.length} planned sessions`, { workouts: gone, back: "/workouts" }) : null;
  if (gone.length) {
    const { error: delError } = await supabase.from("workouts").delete().in("id", goneIds);
    if (delError) fail(dbError(delError, true));
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from("workouts").insert(rows.slice(i, i + 200));
    if (error) {
      // Put everything back the way it was before reporting the failure.
      await supabase.from("workouts").delete().eq("race_id", race.id).eq("generated", true).eq("status", "planned").gte("workout_date", today);
      if (gone.length) await supabase.from("workouts").insert(gone);
      fail(`${dbError(error, true)} Your existing plan was left as it was.`);
    }
  }
  const diff = comparePlans(
    oldRows.map((w) => ({ date: w.workout_date as string, title: w.title as string })),
    rows.map((w) => ({ date: w.workout_date, title: w.title })),
  );
  if (diff.dropped.length) console.warn("plan rebuild removed sessions", race.id, diff.dropped.slice(0, 20));
  const dates = rows.map((r) => r.workout_date).sort();
  const weeks = new Set(rows.map((r) => addDays(r.workout_date, -((new Date(r.workout_date + "T00:00:00Z").getUTCDay() + 6) % 7)))).size;
  return { removed: oldRows.length, added: rows.length, fresh: diff.added, moved: diff.moved, dropped: diff.dropped, undo: diff.dropped.length || diff.moved || displaced.length ? undo : null, skippedDays, first: dates[0] ?? null, last: dates.at(-1) ?? null, weeks };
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

  const result = formData.get("generate") === "on" ? await applyPlan(data) : null;

  revalidatePath("/", "layout");
  redirect(flash(result ? `/races/${data.id}/plan` : "/races", result ? `${planSummary(result, "built")} Review it below and set your training days.` : "Race added. No plan built yet."));
}

/**
 * Edit a race after creating it. Moving the date, type or priority offers a plan rebuild (on by default). Completed
 * sessions and your own sessions are never touched. Without a rebuild, generated sessions that would fall after a
 * new, earlier race day are removed so nothing is planned past the race.
 */
export async function updateRace(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const back = `/races/${id}/edit`;
  const { data: before } = await supabase.from("races").select("*").eq("id", id).maybeSingle<Race>();
  if (!before) fail("Race not found.");
  const fields = parseRace(formData, back);
  const changes = raceChanges(before, fields);
  if (changes.length === 0) redirect(flash(`/races/${id}`, "No changes to save."));

  const { data: after, error } = await supabase.from("races").update(fields).eq("id", id).select("*").single<Race>();
  if (error || !after) redirect(`${back}?error=${encodeURIComponent(error?.message ?? "Could not save the race.")}`);

  const today = await getToday();
  const lines = [`Saved. ${changes.map((c) => c.text).join("; ")}.`];
  let undo: string | null = null;
  if (affectsPlan(changes)) {
    if (after.race_date < today) {
      lines.push("The race date is in the past, so the plan was not rebuilt.");
    } else if (formData.get("rebuild") === "on") {
      const result = await applyPlan(after);
      undo = result.undo ?? null;
      lines.push(planSummary(result, "rebuilt"));
    } else {
      const { supabase: db, userId } = await requireUser();
      const { data: late } = await db.from("workouts").select("*").eq("race_id", id).eq("generated", true).eq("status", "planned").gt("workout_date", after.race_date);
      const n = late?.length ?? 0;
      if (n) {
        undo = await toTrash(db, userId, "plan_sessions", `${after.name}: ${n} planned sessions`, { workouts: late, back: "/workouts" });
        await db.from("workouts").delete().in("id", (late ?? []).map((w) => w.id as string));
      }
      const names = (late ?? []).slice(0, 4).map((w) => `${formatDay(w.workout_date as string)} ${w.title as string}`).join("; ");
      lines.push(n ? `Removed ${n} planned session${n === 1 ? "" : "s"} that fell after the new race day (${names}${n > 4 ? ` and ${n - 4} more` : ""}). Undo puts them back. The rest of the plan is unchanged; use Rebuild plan to re-plan it.` : "The plan was left as is. Use Rebuild plan to re-plan it.");
    }
  }
  revalidatePath("/", "layout");
  redirect(withUndo(flash(`/races/${id}`, lines.join(" ")), undo, "Plan sessions"));
}

export async function regeneratePlan(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const { data } = await supabase.from("races").select("*").eq("id", id).single<Race>();
  if (!data) fail("Race not found.");
  const result = await applyPlan(data);
  revalidatePath("/", "layout");
  redirect(withUndo(flash(`/races/${id}/plan`, planSummary(result, "rebuilt")), result.undo ?? null, "Plan sessions"));
}

export async function deleteRace(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const today = await getToday();
  const { data: race } = await supabase.from("races").select("*").eq("id", id).maybeSingle<Race>();
  const { data: planned } = await supabase.from("workouts").select("*").eq("race_id", id).eq("generated", true).eq("status", "planned").gte("workout_date", today);
  const undo = race ? await toTrash(supabase, userId, "race", race.name, { race, workouts: planned ?? [] }) : null;
  // Remove the unfinished generated sessions; completed history stays (race_id becomes null).
  await supabase.from("workouts").delete().eq("race_id", id).eq("generated", true).eq("status", "planned").gte("workout_date", today);
  const { error } = await supabase.from("races").delete().eq("id", id);
  if (error) {
    console.error("deleteRace failed", error.message);
    redirect(flash("/races", "Couldn't delete the race. Please try again."));
  }
  revalidatePath("/", "layout");
  redirect(withUndo("/races", undo, race?.name ?? "Race"));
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

/**
 * Realign after missed sessions (Runna-style): skip what was missed, or skip it and rebuild the
 * rest of the plan back from race day. Reports what changed.
 */
export async function realignPlan(formData: FormData) {
  const { supabase } = await requireUser();
  const id = String(formData.get("id") ?? "");
  const mode = String(formData.get("mode") ?? "skip");
  const today = await getToday();
  const { data: race } = await supabase.from("races").select("*").eq("id", id).single<Race>();
  if (!race) fail("Race not found.");

  const { data: skipped } = await supabase
    .from("workouts")
    .update({ status: "skipped" })
    .eq("race_id", id)
    .eq("status", "planned")
    .lt("workout_date", today)
    .select("id");
  const nSkipped = skipped?.length ?? 0;

  let undo: string | null = null;
  let message = `Marked ${nSkipped} missed session${nSkipped === 1 ? "" : "s"} as skipped. The rest of the plan is unchanged.`;
  if (mode === "rebuild") {
    const result = await applyPlan(race);
    undo = result.undo ?? null;
    message = `Marked ${nSkipped} missed session${nSkipped === 1 ? "" : "s"} as skipped. ${planSummary(result, "rebuilt")}`;
  }
  revalidatePath("/", "layout");
  redirect(withUndo(`/workouts?notice=${encodeURIComponent(message)}`, undo, "Plan sessions"));
}

/** Saves the user's training days and long-session day, then rebuilds this race's plan around them. */
export async function savePlanPrefs(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const raceId = String(formData.get("race_id") ?? "");
  const back = `/races/${raceId}/plan`;
  const prefs = prefsFromForm(formData);
  if (!prefs) redirect(flash(back, "Pick at least two training days."));
  const { error } = await supabase.from("profiles").upsert({ id: userId, training_prefs: prefs }, { onConflict: "id" });
  if (error) redirect(flash(back, `Couldn't save your days. ${dbError(error)}`));
  const { data: race } = await supabase.from("races").select("*").eq("id", raceId).maybeSingle<Race>();
  if (!race) redirect(flash("/races", "Saved your training days."));
  const result = await applyPlan(race);
  revalidatePath("/", "layout");
  redirect(withUndo(flash(back, `Saved your days. ${planSummary(result, "rebuilt")}`), result.undo ?? null, "Plan sessions"));
}
