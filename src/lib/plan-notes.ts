import { SEASON_PHASE_LABEL, type PlanNote } from "./season";
import type { WeekTemplate } from "./week-template";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const hours = (min: number) => `${Math.round((min / 60) * 10) / 10}h`;

/**
 * The messages a plan preview shows about the weekly template: what it can't hold, what a blackout left out, and what
 * a pinned plan was scaled by. One line per kind of problem, not one per week.
 */
export function describeNotes(plan: { notes: PlanNote[] }): string[] {
  const out: string[] = [];

  const cap = new Map<string, { weeks: number; want: number; hold: number }>();
  for (const n of plan.notes) {
    if (n.note.kind !== "capacity") continue;
    const cur = cap.get(n.phase);
    const gap = n.note.wantMin - n.note.holdMin;
    if (!cur) cap.set(n.phase, { weeks: 1, want: n.note.wantMin, hold: n.note.holdMin });
    else {
      cur.weeks++;
      if (gap > cur.want - cur.hold) {
        cur.want = n.note.wantMin;
        cur.hold = n.note.holdMin;
      }
    }
  }
  for (const [phase, c] of cap) {
    const label = SEASON_PHASE_LABEL[phase as keyof typeof SEASON_PHASE_LABEL];
    out.push(`${label} ${c.weeks === 1 ? "week wants" : `weeks want up to`} ${hours(c.want)}; your template holds ~${hours(c.hold)}${c.weeks > 1 ? ` (${c.weeks} weeks)` : ""}. Add a slot or accept less?`);
  }

  const lost = new Map<string, { weeks: number; why?: string }>();
  for (const n of plan.notes) {
    if (n.note.kind !== "unplaced") continue;
    const k = `${DAYS[n.note.dow]} ${n.note.slot}`;
    lost.set(k, { weeks: (lost.get(k)?.weeks ?? 0) + 1, why: n.note.why });
  }
  for (const [slot, v] of lost) out.push(`${slot} ${v.why ? `isn't scheduled: ${v.why}` : "falls in a blackout and the day has no free half, so it isn't scheduled"} (${v.weeks} ${v.weeks === 1 ? "week" : "weeks"}).`);

  const scaled = new Map<string, { scale: number; weeks: number }>();
  for (const n of plan.notes) {
    if (n.note.kind !== "scaled") continue;
    const k = `${n.note.name} in ${n.note.reason}s|${Math.round(n.note.scale * 100)}`;
    const cur = scaled.get(k);
    scaled.set(k, { scale: n.note.scale, weeks: (cur?.weeks ?? 0) + 1 });
  }
  for (const [k, v] of scaled) out.push(`"${k.split(" in ")[0]}" is scaled to ${Math.round(v.scale * 100)}% in ${k.split(" in ")[1].split("|")[0]} (${v.weeks} ${v.weeks === 1 ? "week" : "weeks"}).`);

  const limit = plan.notes.find((n) => n.note.kind === "limit");
  if (limit && limit.note.kind === "limit") out.push(`Your ${limit.note.maxHours}h weekly cap holds some weeks below what the plan wants.`);
  return out;
}

/**
 * Legs within 48 hours before a key session (the long ride, the long run, or a run or ride that isn't flagged easy)
 * would cost that session. Returns one line per clash. Legs the day of a session, or after it, is fine.
 */
export function legsClashes(t: WeekTemplate, label = ""): string[] {
  const out: string[] = [];
  for (let d = 0; d < 7; d++) {
    for (const half of ["am", "pm"] as const) {
      if (t.days[d][half]?.kind !== "legs") continue;
      for (let e = d + 1; e <= Math.min(6, d + 2); e++) {
        for (const h of ["am", "pm"] as const) {
          const s = t.days[e][h];
          if (s && ((s.kind === "bike" || s.kind === "run") && (s.long || !s.easy))) out.push(`${label}Legs on ${DAYS[d]} is within 48h of ${DAYS[e]}'s ${s.long ? "long " : ""}${s.kind}.`);
        }
      }
    }
  }
  return out;
}
