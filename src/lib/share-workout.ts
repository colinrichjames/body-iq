import { formatDay } from "./dates";
import { fmtDist, type DistUnit } from "./distance";
import type { Workout } from "./types";

type Shareable = Pick<Workout, "title" | "sport" | "status" | "workout_date" | "planned_duration_min" | "actual_duration_min" | "planned_distance_km" | "actual_distance_km" | "structure" | "description">;

export const exerciseLabel = (e: NonNullable<NonNullable<Workout["structure"]>["exercises"]>[number]) => {
  const amount = e.seconds ? `${e.sets ? `${e.sets} x ` : ""}${e.seconds}s` : e.reps ? `${e.sets ? `${e.sets} x ` : ""}${e.reps}${e.unit === "m" ? " m" : ""}` : e.sets ? `${e.sets} sets` : "";
  return [e.name, amount, e.weight_lb ? `@ ${Math.round(e.weight_lb * 10) / 10} lb` : ""].filter(Boolean).join(" ");
};

/**
 * Plain text for sharing a session in a message: title and day, length or distance, then the exercises or blocks.
 * No personal data (no weight, health or notes beyond the plan itself). `link` is added as the last line when given.
 */
export function workoutShareText(w: Shareable, unit: DistUnit, link?: string): { title: string; text: string } {
  const done = w.status === "completed";
  const minutes = done ? (w.actual_duration_min ?? w.planned_duration_min) : w.planned_duration_min;
  const km = done ? (w.actual_distance_km ?? w.planned_distance_km) : w.planned_distance_km;
  const facts = [minutes ? `${minutes} min` : null, km ? fmtDist(Number(km), unit) : null].filter(Boolean).join(", ");
  const s = w.structure;
  const lines = [`${w.title}`, `${formatDay(w.workout_date, { weekday: true })}${facts ? ` · ${facts}` : ""}${done ? " · done" : ""}`];
  if (s?.exercises?.length) {
    lines.push("", ...(s.rounds ? [`${s.rounds} rounds${s.rest_sec ? `, rest ${s.rest_sec}s between rounds` : ""}:`] : []), ...s.exercises.map((e) => `- ${exerciseLabel(e)}`));
  } else if (s?.blocks?.length) {
    lines.push("", ...s.blocks.map((b) => `- ${b.name}${b.detail ? `: ${b.detail}` : ""}${b.minutes ? ` (${b.minutes} min)` : ""}`));
  } else if (w.description) {
    lines.push("", w.description.trim().slice(0, 400));
  }
  if (link) lines.push("", link);
  return { title: w.title, text: lines.join("\n") };
}
