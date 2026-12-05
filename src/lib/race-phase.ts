import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeasonPhase, SeasonWeek } from "./season";
import { addDays, diffDays } from "./dates";
import { planWeeks, type Phase } from "./plan";
import type { RaceType } from "./types";

export const PHASE_INFO: Record<Phase, { label: string; blurb: string }> = {
  base: { label: "Base", blurb: "Easy volume and consistency. Build the habit and the aerobic engine." },
  build: { label: "Build", blurb: "Volume and quality sessions climb. This is where fitness is made." },
  peak: { label: "Peak", blurb: "Your hardest, most race-specific weeks. Protect sleep and food." },
  taper: { label: "Taper", blurb: "Volume drops, sharpness stays. Arrive fresh, not fit-less." },
};

export type PhaseInfo = { phase: Phase; label: string; blurb: string; week: number; totalWeeks: number; raceWeek: boolean; text: string };

/**
 * The plan's start: the earliest day of the newest batch of generated sessions. A rebuild re-plans from its own
 * start date, so only the latest batch tells which phase today's sessions belong to.
 */
export function planStartFrom(rows: { workout_date: string; created_at: string }[]): string | null {
  if (!rows.length) return null;
  const newest = Math.max(...rows.map((r) => Date.parse(r.created_at)));
  const batch = rows.filter((r) => newest - Date.parse(r.created_at) <= 15 * 60 * 1000);
  return batch.map((r) => r.workout_date).sort()[0] ?? null;
}

/** Phase for a given day of a race's plan, e.g. "Build phase, week 5 of 12". Null with no plan or after the race. */
export function phaseInfo(raceType: RaceType, raceDate: string, today: string, planStart: string | null): PhaseInfo | null {
  if (!planStart || diffDays(today, raceDate) < 0) return null;
  const weeks = planWeeks(raceType, planStart <= raceDate ? planStart : today, raceDate);
  const day = today < planStart ? planStart : today;
  let idx = weeks.findIndex((w) => w.weekStart <= day && day < addDays(w.weekStart, 7));
  if (idx < 0) idx = weeks.length - 1;
  const w = weeks[idx];
  const info = PHASE_INFO[w.phase];
  const text = w.isRaceWeek ? "Race week" : `${info.label} phase, week ${idx + 1} of ${weeks.length}`;
  return { phase: w.phase, label: info.label, blurb: w.isRaceWeek ? "Keep it light and boring. Everything is already done." : info.blurb, week: idx + 1, totalWeeks: weeks.length, raceWeek: w.isRaceWeek, text };
}

type Row = { race_id: string | null; workout_date: string; created_at: string };

/** Plan start per race from generated sessions. */
export function planStarts(rows: Row[]): Map<string, string> {
  const by = new Map<string, Row[]>();
  for (const r of rows) if (r.race_id) by.set(r.race_id, [...(by.get(r.race_id) ?? []), r]);
  const out = new Map<string, string>();
  for (const [id, rs] of by) {
    const s = planStartFrom(rs);
    if (s) out.set(id, s);
  }
  return out;
}

// --- Season plan phase (one phase at a time across all races) ---------------------------------------------

export const SEASON_BLURB: Record<SeasonPhase, string> = {
  base: "Easy volume and consistency. Build the habit and the aerobic engine.",
  build: "Volume and quality sessions climb. This is where fitness is made.",
  peak: "Your hardest, most race-specific weeks. Protect sleep and food.",
  taper: "Volume drops, sharpness stays. Arrive fresh, not fit-less.",
  race: "Keep it light and boring. Everything is already done.",
  recovery: "Absorb the work. Easy days, good food, extra sleep.",
  maintain: "Hold your fitness without adding load. The next race is close.",
};
const SEASON_LABEL: Record<SeasonPhase, string> = { base: "Base", build: "Build", peak: "Peak", taper: "Taper", race: "Race week", recovery: "Recovery", maintain: "Maintain" };

export type SeasonPhaseInfo = { phase: SeasonPhase; label: string; blurb: string; week: number; totalWeeks: number; raceWeek: boolean; text: string };

/** The single season phase for today from the active plan's weeks, e.g. "Build phase, week 5 of 12". Null outside the plan. */
export function seasonPhaseInfo(weeks: Pick<SeasonWeek, "weekStart" | "weekEnd" | "phase" | "segWeek" | "segTotal">[], today: string): SeasonPhaseInfo | null {
  const w = weeks.find((x) => today >= x.weekStart && today <= x.weekEnd);
  if (!w) return null;
  const label = SEASON_LABEL[w.phase];
  return { phase: w.phase, label, blurb: SEASON_BLURB[w.phase], week: w.segWeek, totalWeeks: w.segTotal, raceWeek: w.phase === "race", text: w.phase === "race" ? "Race week" : `${label} phase, week ${w.segWeek} of ${w.segTotal}` };
}

/** Reads the active season plan and returns today's phase, or null with no plan. */
export async function loadSeasonPhase(supabase: SupabaseClient, today: string): Promise<SeasonPhaseInfo | null> {
  const { data } = await supabase.from("season_plans").select("timeline").eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle<{ timeline?: { weeks?: SeasonWeek[] } }>();
  return seasonPhaseInfo(data?.timeline?.weeks ?? [], today);
}
