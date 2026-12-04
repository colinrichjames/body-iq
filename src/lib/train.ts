import { fmtDist } from "./distance";
import { SPORT_NAME } from "./sport";
import type { DailyHealth, Workout } from "./types";

type Summarised = Pick<Workout, "sport" | "structure" | "planned_distance_km" | "planned_duration_min" | "distance_unit">;

/** One line under a session name: exercise count, or distance and duration. Never empty. */
export function sessionSummary(w: Summarised): string {
  const parts: string[] = [];
  const ex = w.structure?.exercises?.length ?? 0;
  const blocks = w.structure?.blocks?.length ?? 0;
  if (ex > 0) parts.push(`${ex} exercise${ex === 1 ? "" : "s"}`);
  else if (blocks > 0) parts.push(`${blocks} block${blocks === 1 ? "" : "s"}`);
  if (w.planned_distance_km && Number(w.planned_distance_km) > 0) parts.push(fmtDist(Number(w.planned_distance_km), w.distance_unit ?? "mi"));
  if (w.planned_duration_min) parts.push(`${w.planned_duration_min} min`);
  return parts.length ? parts.join(" · ") : (SPORT_NAME[w.sport] ?? "Session");
}

/** The key metric for a compact list row: duration, else distance. */
export function keyMetric(w: Summarised): string {
  if (w.planned_duration_min) return `${w.planned_duration_min} min`;
  if (w.planned_distance_km && Number(w.planned_distance_km) > 0) return fmtDist(Number(w.planned_distance_km), w.distance_unit ?? "mi");
  return "";
}

/** Completed vs planned for a set of plan sessions (skipped ones are not counted as planned). */
export function planCounts(rows: Pick<Workout, "status">[]): { done: number; planned: number } {
  const live = rows.filter((r) => r.status !== "skipped");
  return { done: live.filter((r) => r.status === "completed").length, planned: live.length };
}

/**
 * Steps for the tile. Today's value when synced; otherwise the newest earlier value labelled "last synced";
 * null when nothing was ever synced. A missing value is never turned into 0.
 */
export function pickSteps(rows: Pick<DailyHealth, "day" | "steps">[], today: string): { value: number; stale: boolean } | null {
  const withSteps = rows.filter((r) => r.steps !== null && r.steps !== undefined).sort((a, b) => (a.day < b.day ? 1 : -1));
  const top = withSteps[0];
  if (!top) return null;
  return { value: Number(top.steps), stale: top.day !== today };
}

export const weekdayShort = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
