import { diffDays } from "./dates";
import type { Workout } from "./types";

export type Reminder = { key: string; text: string; href: string; action: string };

/** Hour of the day (0-23) in a time zone. */
export function hourIn(timeZone: string, at: Date = new Date()): number {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at));
  return Number.isFinite(h) ? h % 24 : 12;
}

/**
 * Nudges that are due right now, computed from your data each time the home screen opens. Nothing is sent in the
 * background; for alerts that reach you when the app is closed, use the calendar file in Settings.
 */
export function dueReminders(input: {
  today: string;
  hour: number;
  /** Today's workouts, any status. */
  todays: Pick<Workout, "id" | "title" | "status">[];
  caloriesToday: number;
  lastScanDay: string | null;
}): Reminder[] {
  const out: Reminder[] = [];
  for (const w of input.todays) {
    if (w.status === "in_progress") out.push({ key: `resume-${w.id}`, text: `${w.title} is in progress.`, href: `/workouts/${w.id}/start`, action: "Resume" });
  }
  const next = input.todays.find((w) => w.status === "planned");
  if (next) out.push({ key: `today-${next.id}`, text: `Planned today: ${next.title}.`, href: `/workouts/${next.id}`, action: "Open" });
  if (input.hour >= 18 && input.caloriesToday <= 0) out.push({ key: "food", text: "No food logged today.", href: "/nutrition/log", action: "Log food" });
  const scan = scanReminder(input.lastScanDay, input.today);
  if (scan) out.push(scan);
  return out;
}

/** The nudge to log a body scan when the last one is two weeks old or more. Shown on the Profile tab. */
export function scanReminder(lastScanDay: string | null, today: string): Reminder | null {
  if (!lastScanDay) return null;
  const days = diffDays(lastScanDay, today);
  return days >= 14 ? { key: "scan", text: `Last body scan was ${days} days ago.`, href: "/scans", action: "Log a scan" } : null;
}
