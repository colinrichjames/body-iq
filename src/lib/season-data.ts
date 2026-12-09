import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, diffDays, startOfWeek } from "./dates";
import { comparePlans, type PlanSession } from "./plan-summary";
import {
  generateSeason,
  phaseRuns,
  sameDayDuplicates,
  sanitizeSeasonPrefs,
  SEASON_PHASE_LABEL,
  timelineText,
  type SeasonPlan,
  type SeasonPrefs,
  type SeasonRace,
  type SeasonWeek,
} from "./season";
import { loadHistory } from "./progression-data";
import type { Effort } from "./session-library";
import type { HistSession } from "./progression";
import { MOVEMENTS } from "./exercise-catalog";
import { describeNotes } from "./plan-notes";
import { toTrash } from "./trash";
import type { Race } from "./types";

type Row = Record<string, unknown> & { id: string; workout_date: string; title: string; sport: string; status: string };

export type SeasonContext = {
  today: string;
  races: SeasonRace[];
  prefs: SeasonPrefs;
  /** The prefs the active plan was built with, so a cancelled change can be put back. */
  planPrefs: SeasonPrefs | null;
  active: { id: string; sig: string; weeks: SeasonWeek[]; prefs: SeasonPrefs } | null;
  /** Generated sessions from today on that are still planned: the ones a regeneration may replace. */
  old: Row[];
  lockedDates: Record<string, number>;
  missed: Row[];
  /** Logged lifts and session ratings, only loaded when the athlete uses a weekly template. */
  history: Record<string, HistSession[]>;
  efforts: Record<string, Effort>;
};

/**
 * What the saved plan was built from. Remembered swaps and the weather location don't change the plan's shape, and
 * unused template settings are left out so plans saved before they existed stay current.
 */
export const signature = (races: SeasonRace[], prefs: SeasonPrefs, today: string) => {
  const { subs, weather, fuel, template, pins, library, blocks, templateBuild, templateTaper, noCardio, swimDays, afterWork, ...rest } = prefs;
  void subs;
  void weather;
  void fuel;
  const shape = { ...rest, ...(template ? { template } : {}), ...(Object.keys(pins).length ? { pins } : {}), ...(Object.keys(library).length ? { library } : {}), ...(blocks ? { blocks } : {}), ...(templateBuild ? { templateBuild } : {}), ...(templateTaper ? { templateTaper } : {}), ...(noCardio.length ? { noCardio } : {}), ...(swimDays ? { swimDays } : {}), ...(afterWork ? { afterWork } : {}) };
  return JSON.stringify([races.filter((r) => r.date >= today).map((r) => [r.id, r.date, r.priority, r.type]).sort(), shape]);
};

export function toSeasonRace(r: Race): SeasonRace {
  return { id: r.id, name: r.name, date: r.race_date, type: r.race_type, priority: r.priority };
}

/** Everything the generator and the diff need, read in parallel. */
export async function loadSeasonContext(supabase: SupabaseClient, userId: string, today: string, overridePrefs?: SeasonPrefs): Promise<SeasonContext> {
  const weekStart = startOfWeek(today);
  const [races, prof, plan, future, missed] = await Promise.all([
    supabase.from("races").select("*").returns<Race[]>(),
    supabase.from("profiles").select("training_prefs,plan_prefs").eq("id", userId).maybeSingle<{ training_prefs: { days?: number[]; longDay?: number } | null; plan_prefs: unknown }>(),
    supabase.from("season_plans").select("id,prefs,timeline").eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle<{ id: string; prefs: unknown; timeline: { sig?: string; weeks?: SeasonWeek[] } }>(),
    supabase.from("workouts").select("*").gte("workout_date", today).returns<Row[]>(),
    supabase.from("workouts").select("*").eq("generated", true).eq("status", "planned").gte("workout_date", weekStart).lt("workout_date", today).returns<Row[]>(),
  ]);
  const prefs = overridePrefs ?? sanitizeSeasonPrefs(prof.data?.plan_prefs, prof.data?.training_prefs);
  const rows = future.data ?? [];
  const old = rows.filter((w) => w.generated && w.status === "planned");
  const lockedDates: Record<string, number> = {};
  for (const w of rows) {
    if (w.generated && w.status === "planned") continue;
    lockedDates[w.workout_date] = (lockedDates[w.workout_date] ?? 0) + Number(w.planned_duration_min ?? 0);
  }
  let history: Record<string, HistSession[]> = {};
  const efforts: Record<string, Effort> = {};
  if (prefs.template) {
    const names = [...new Set([...MOVEMENTS.flatMap((m) => m.options.map((o) => o.name)), ...Object.values(prefs.library).flat(), ...Object.values(prefs.subs)])];
    history = await loadHistory(supabase, today, { names, days: 120 });
    const { data: rated } = await supabase.from("workouts").select("workout_date,effort").not("effort", "is", null).gte("workout_date", addDays(today, -120)).returns<{ workout_date: string; effort: Effort }[]>();
    for (const r of rated ?? []) efforts[r.workout_date] = r.effort;
  }
  const active = plan.data ? { id: plan.data.id, sig: plan.data.timeline?.sig ?? "", weeks: plan.data.timeline?.weeks ?? [], prefs: sanitizeSeasonPrefs(plan.data.prefs) } : null;
  return {
    today,
    races: (races.data ?? []).map(toSeasonRace),
    prefs,
    planPrefs: active?.prefs ?? null,
    active,
    old,
    lockedDates,
    missed: missed.data ?? [],
    history,
    efforts,
  };
}

/** True when the saved plan no longer matches today's races and preferences (or there is none yet). */
export function isStale(ctx: SeasonContext): boolean {
  if (!ctx.races.some((r) => r.date >= ctx.today)) return ctx.old.length > 0;
  return !ctx.active || ctx.active.sig !== signature(ctx.races, ctx.prefs, ctx.today);
}

export function proposeSeason(ctx: SeasonContext): SeasonPlan {
  const shifted = new Set(ctx.old.filter((o) => typeof o.description === "string" && o.description.startsWith("Moved from ")).map((o) => `${String(o.description).slice(11, 21)}|${o.title}`));
  const missed = ctx.prefs.missed === "shift" ? ctx.missed.filter((m) => !shifted.has(`${m.workout_date}|${m.title}`)) : [];
  return generateSeason({
    races: ctx.races,
    today: ctx.today,
    prefs: ctx.prefs,
    lockedDates: ctx.lockedDates,
    history: ctx.history,
    efforts: ctx.efforts,
    missed: missed.map((m) => ({
      workout_date: m.workout_date,
      sport: m.sport as never,
      title: m.title,
      description: String(m.description ?? ""),
      planned_duration_min: (m.planned_duration_min as number | null) ?? null,
      structure: (m.structure as never) ?? null,
    })),
  });
}

export type SeasonDiff = {
  added: number;
  moved: number;
  removed: number;
  unchanged: number;
  dropped: PlanSession[];
  /** Days that held more than one planned session before. */
  duplicateDaysBefore: number;
  duplicateDaysAfter: number;
  beforeText: string;
  afterText: string;
  beforeRuns: { label: string; weeks: number }[];
  afterRuns: { label: string; weeks: number }[];
  noChange: boolean;
  /** What the weekly template couldn't hold, blackouts that dropped a session, and pinned-plan scaling. */
  notes: string[];
};

export function diffSeason(ctx: SeasonContext, plan: SeasonPlan): SeasonDiff {
  const oldS = ctx.old.map((o) => ({ date: o.workout_date, title: o.title }));
  const newS = plan.sessions.map((s) => ({ date: s.workout_date, title: s.title }));
  const c = comparePlans(oldS, newS);
  const dups = (list: { workout_date: string; title: string }[]) => sameDayDuplicates(list).length;
  const beforeWeeks = ctx.active?.weeks ?? [];
  const label = (p: { phase: keyof typeof SEASON_PHASE_LABEL }) => SEASON_PHASE_LABEL[p.phase];
  const byRace = new Set(ctx.old.map((o) => String(o.race_id ?? "")).filter(Boolean));
  const beforeText = beforeWeeks.length ? timelineText(beforeWeeks) : ctx.old.length ? `${byRace.size || 1} separate race ${byRace.size === 1 ? "plan" : "plans"}, ${ctx.old.length} sessions` : "No plan yet";
  return {
    added: c.added,
    moved: c.moved,
    removed: c.dropped.length,
    unchanged: c.unchanged,
    dropped: c.dropped,
    duplicateDaysBefore: dups(ctx.old.map((o) => ({ workout_date: o.workout_date, title: o.title }))),
    duplicateDaysAfter: dups(plan.sessions),
    beforeText,
    notes: describeNotes(plan),
    afterText: plan.offSeason ? "Off-season" : timelineText(plan.weeks),
    beforeRuns: phaseRuns(beforeWeeks).map((r) => ({ label: label(r), weeks: r.weeks })),
    afterRuns: phaseRuns(plan.weeks).map((r) => ({ label: label(r), weeks: r.weeks })),
    noChange: c.added === 0 && c.moved === 0 && c.dropped.length === 0 && !!ctx.active && ctx.active.sig === signature(ctx.races, ctx.prefs, ctx.today),
  };
}

/**
 * Makes the proposed plan the active one. Sessions that are identical (same day and title) are left alone; other
 * planned generated sessions from today on go to the trash first, then the new ones are inserted. Completed,
 * in-progress, skipped and user-made sessions, and anything before today, are never touched.
 */
export async function applySeason(supabase: SupabaseClient, userId: string, ctx: SeasonContext, plan: SeasonPlan): Promise<{ undo: string | null; error?: string }> {
  const keepKey = (d: string, t: string) => `${d}|${t}`;
  const wanted = new Map<string, number>();
  plan.sessions.forEach((s) => wanted.set(keepKey(s.workout_date, s.title), (wanted.get(keepKey(s.workout_date, s.title)) ?? 0) + 1));
  const keepIds = new Set<string>();
  const used = new Map<string, number>();
  for (const o of ctx.old) {
    const k = keepKey(o.workout_date, o.title);
    if ((used.get(k) ?? 0) < (wanted.get(k) ?? 0)) {
      used.set(k, (used.get(k) ?? 0) + 1);
      keepIds.add(o.id);
    }
  }
  const remove = ctx.old.filter((o) => !keepIds.has(o.id));
  const have = new Map<string, number>();
  ctx.old.filter((o) => keepIds.has(o.id)).forEach((o) => have.set(keepKey(o.workout_date, o.title), (have.get(keepKey(o.workout_date, o.title)) ?? 0) + 1));
  const seen = new Map<string, number>();
  const toInsert = plan.sessions.filter((s) => {
    const k = keepKey(s.workout_date, s.title);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n > (have.get(k) ?? 0);
  });

  const { data: created, error: planErr } = await supabase
    .from("season_plans")
    .insert({ user_id: userId, status: "active", prefs: ctx.prefs, timeline: { sig: signature(ctx.races, ctx.prefs, ctx.today), weeks: plan.weeks } })
    .select("id")
    .single<{ id: string }>();
  if (planErr || !created) return { undo: null, error: "Couldn't save the season plan. Your existing plan was left as it was." };

  const undo = await toTrash(supabase, userId, "season_plan", `Season plan: ${toInsert.length} added, ${remove.length} removed`, {
    workouts: remove,
    newPlanId: created.id,
    prevPlanId: ctx.active?.id ?? null,
    prevPrefs: ctx.planPrefs,
    back: "/workouts",
  });

  if (remove.length) {
    const { error } = await supabase.from("workouts").delete().in("id", remove.map((r) => r.id)).eq("generated", true).eq("status", "planned");
    if (error) {
      await supabase.from("season_plans").delete().eq("id", created.id);
      return { undo: null, error: "Couldn't update your sessions. Your existing plan was left as it was." };
    }
  }
  const rows = toInsert.map(({ phase, ...s }) => {
    void phase;
    return { ...s, user_id: userId, generated: true, status: "planned", season_plan_id: created.id };
  });
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from("workouts").insert(rows.slice(i, i + 200));
    if (error) {
      await supabase.from("workouts").delete().eq("season_plan_id", created.id).eq("generated", true).eq("status", "planned");
      if (remove.length) await supabase.from("workouts").insert(remove);
      await supabase.from("season_plans").delete().eq("id", created.id);
      return { undo: null, error: "Couldn't save the new sessions. Your existing plan was left as it was." };
    }
  }
  if (ctx.active) await supabase.from("season_plans").update({ status: "superseded" }).eq("id", ctx.active.id);
  return { undo };
}

/** Days from today to the first date, for countdowns. */
export const daysTo = (today: string, date: string) => diffDays(today, date);
export { addDays };
