import { describe, expect, it } from "vitest";
import { buildTimeline, dayFlags, defaultWorkDay, freeDayTips, fromMin, sanitizePattern, sanitizeWorkDay, suggestMoves, suggestStart, timeLabel, toMin, weekTotals, workFor, type SugWorkout, type TLWorkout, type WorkDay } from "./day-plan";

const office: WorkDay = { mode: "office", start: "09:00", end: "17:30", commute: 30 };
const wfh: WorkDay = { mode: "wfh", start: "09:00", end: "17:30", commute: 0 };
const off: WorkDay = { mode: "off", start: null, end: null, commute: 0 };
let n = 0;
const W = (o: Partial<TLWorkout> = {}): TLWorkout => ({ id: `w${++n}`, title: "Session", sport: "strength", status: "planned", minutes: 60, start_time: null, slot: null, ...o });

describe("times", () => {
  it("converts and labels", () => {
    expect(toMin("15:30")).toBe(930);
    expect(toMin("15:30:00")).toBe(930);
    expect(fromMin(930)).toBe("15:30");
    expect(timeLabel(930)).toBe("3:30 PM");
    expect(timeLabel(0)).toBe("12:00 AM");
    expect(timeLabel(12 * 60)).toBe("12:00 PM");
  });
});

describe("work days", () => {
  it("cleans input and clears hours on a day off", () => {
    expect(sanitizeWorkDay({ mode: "office", start: "08:00", end: "16:30", commute: 45 })).toEqual({ mode: "office", start: "08:00", end: "16:30", commute: 45 });
    expect(sanitizeWorkDay({ mode: "off", start: "08:00", end: "16:00", commute: 20 })).toEqual({ mode: "off", start: null, end: null, commute: 20 });
    expect(sanitizeWorkDay({ mode: "nope" })).toBeNull();
    expect(sanitizeWorkDay({ mode: "wfh", start: "bad", commute: 9999 })?.commute).toBe(240);
  });
  it("a day's own setting beats the default", () => {
    const pattern = sanitizePattern({ "0": office, "1": wfh });
    expect(workFor("2026-12-28", pattern, {})).toEqual({ work: office, source: "default" });
    expect(workFor("2026-12-28", pattern, { "2026-12-28": off })).toEqual({ work: off, source: "day" });
    expect(workFor("2026-12-30", pattern, {})).toEqual({ work: null, source: "none" });
  });
  it("has sensible defaults", () => {
    expect(defaultWorkDay("office").commute).toBe(30);
    expect(defaultWorkDay("wfh").commute).toBe(0);
    expect(defaultWorkDay("off").start).toBeNull();
  });
});

describe("timeline", () => {
  it("puts work, commute and timed sessions in order and lists untimed ones apart", () => {
    const run = W({ title: "Run", sport: "run", start_time: "06:00:00", minutes: 45 });
    const gym = W({ title: "Gym", start_time: "18:30", minutes: 60 });
    const loose = W({ title: "Swim" });
    const t = buildTimeline({ work: office, workouts: [gym, loose, run] });
    expect(t.blocks.map((b) => b.label)).toEqual(["Run", "Commute", "Work (office)", "Commute", "Gym"]);
    expect(t.unscheduled.map((w) => w.title)).toEqual(["Swim"]);
    expect(t.conflicts).toEqual([]);
  });
  it("skipped sessions are ignored", () => {
    const t = buildTimeline({ work: wfh, workouts: [W({ status: "skipped", start_time: "10:00" })] });
    expect(t.blocks.filter((b) => b.kind === "workout")).toHaveLength(0);
  });
  it("flags a session that overlaps work, another session, or ends late", () => {
    const a = W({ title: "Bike", sport: "bike", start_time: "08:30", minutes: 60 });
    const b = W({ title: "Gym", start_time: "09:00", minutes: 60 });
    const late = W({ title: "Swim", sport: "swim", start_time: "20:30", minutes: 60 });
    const t = buildTimeline({ work: wfh, workouts: [a, b, late] });
    const text = t.conflicts.map((c) => c.text).join("|");
    expect(text).toContain("Bike (8:30 AM to 9:30 AM) overlaps work");
    expect(text).toContain("overlaps Gym");
    expect(text).toContain("Swim would end at 9:30 PM");
  });
  it("back-to-back is not a conflict", () => {
    const t = buildTimeline({ work: off, workouts: [W({ start_time: "07:00", minutes: 60 }), W({ start_time: "08:00", minutes: 60 })] });
    expect(t.conflicts).toEqual([]);
  });
});

describe("suggestStart", () => {
  it("pm slot goes after work and commute", () => {
    expect(suggestStart({ minutes: 60, work: office, workouts: [], slot: "pm" })).toBe(18 * 60 + 15);
  });
  it("am slot starts early and steps past a session already there", () => {
    const early = W({ start_time: "06:00", minutes: 60 });
    expect(suggestStart({ minutes: 45, work: office, workouts: [early], slot: "am" })).toBe(7 * 60 + 15);
  });
  it("returns null when nothing fits before 9 PM", () => {
    const all = [W({ start_time: "06:00", minutes: 900 })];
    expect(suggestStart({ minutes: 60, work: off, workouts: all, slot: null })).toBeNull();
  });
});

describe("flags", () => {
  const rules = { poolDays: [0, 2, 4], noCardio: [3] };
  it("long session on an office day", () => {
    const f = dayFlags("2026-12-26", office, [W({ title: "Long ride", sport: "bike", minutes: 180 })], rules);
    expect(f.join()).toContain("Long ride is a long session on a office day");
  });
  it("swim off a pool day and cardio on a no-cardio day", () => {
    expect(dayFlags("2026-12-29", wfh, [W({ title: "Swim", sport: "swim" })], rules).join()).toContain("can't get to the pool");
    expect(dayFlags("2026-12-31", wfh, [W({ title: "Run", sport: "run" })], rules).join()).toContain("no-cardio day");
  });
});

describe("suggestMoves", () => {
  const days = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
  const work: Record<string, WorkDay> = { "2026-12-28": office, "2026-12-29": office, "2026-12-30": office, "2026-12-31": wfh, "2027-01-01": off, "2027-01-02": office, "2027-01-03": office };
  const rules = { poolDays: null, noCardio: [] as number[] };
  const ride = (date: string, o: Partial<SugWorkout> = {}): SugWorkout => ({ ...W({ title: "Long ride", sport: "bike", minutes: 180 }), date, ...o });

  it("offers the nearest free day in the same week, never silently", () => {
    const s = suggestMoves({ days, today: "2026-12-28", workouts: [ride("2027-01-02")], work, rules, dismissed: [] });
    expect(s).toHaveLength(1);
    expect(s[0].toDate).toBe("2027-01-01");
    expect(s[0].text).toBe("Move Long ride to Fri (Off)?");
  });
  it("skips a free day that already has a long session and honours dismissals", () => {
    const other = ride("2027-01-01", { title: "Long run", sport: "run", minutes: 100 });
    const s = suggestMoves({ days, today: "2026-12-28", workouts: [ride("2027-01-02"), other], work, rules, dismissed: [] });
    expect(s[0].toDate).toBe("2026-12-31");
    const dismissed = suggestMoves({ days, today: "2026-12-28", workouts: [ride("2027-01-02")], work, rules, dismissed: [`${ride("x").id}:nope`] });
    expect(dismissed).toHaveLength(1);
    const w = ride("2027-01-02");
    expect(suggestMoves({ days, today: "2026-12-28", workouts: [w], work, rules, dismissed: [`${w.id}:2027-01-01`] })[0].toDate).toBe("2026-12-31");
  });
  it("never suggests the past, done sessions, short sessions or free-day sessions", () => {
    expect(suggestMoves({ days, today: "2027-01-02", workouts: [ride("2026-12-29")], work, rules, dismissed: [] })).toEqual([]);
    expect(suggestMoves({ days, today: "2026-12-28", workouts: [ride("2027-01-02", { status: "completed" })], work, rules, dismissed: [] })).toEqual([]);
    expect(suggestMoves({ days, today: "2026-12-28", workouts: [ride("2027-01-02", { minutes: 60 })], work, rules, dismissed: [] })).toEqual([]);
    expect(suggestMoves({ days, today: "2026-12-28", workouts: [ride("2026-12-31")], work, rules, dismissed: [] })).toEqual([]);
  });
  it("a long swim only moves to a pool day", () => {
    const swim = ride("2027-01-02", { title: "Long swim", sport: "swim", minutes: 120 });
    const s = suggestMoves({ days, today: "2026-12-28", workouts: [swim], work, rules: { poolDays: [3], noCardio: [] }, dismissed: [] });
    expect(s[0].toDate).toBe("2026-12-31");
    expect(suggestMoves({ days, today: "2026-12-28", workouts: [swim], work, rules: { poolDays: [0], noCardio: [] }, dismissed: [] })).toEqual([]);
  });
  it("tips on empty free days", () => {
    const tips = freeDayTips({ days, today: "2026-12-28", workouts: [], work });
    expect(tips).toEqual(["Thu is WFH with little planned: room for a longer or a second session.", "Fri is Off with little planned: room for a longer or a second session."]);
  });
});

describe("weekTotals", () => {
  const w = (o: object) => ({ date: "2026-12-28", sport: "bike", status: "planned", planned_duration_min: 60, actual_duration_min: null, planned_distance_km: null, actual_distance_km: null, ...o });
  it("totals time, distance, longest efforts and completion", () => {
    const t = weekTotals([
      w({ sport: "bike", planned_duration_min: 180, planned_distance_km: 80, status: "completed", actual_duration_min: 170, actual_distance_km: 78 }),
      w({ sport: "run", planned_duration_min: 90, planned_distance_km: 15 }),
      w({ sport: "swim", planned_duration_min: 45 }),
      w({ sport: "strength", planned_duration_min: 60 }),
      w({ sport: "bike", planned_duration_min: 999, status: "skipped" }),
    ]);
    expect(t.sessions).toBe(4);
    expect(t.done).toBe(1);
    expect(t.plannedMin).toBe(170 + 90 + 45 + 60);
    expect(t.doneMin).toBe(170);
    expect(t.completionPct).toBe(25);
    expect(t.bySport.bike).toEqual({ min: 170, km: 78 });
    expect(t.strength).toBe(1);
    expect(t.longestRideMin).toBe(170);
    expect(t.longestRunMin).toBe(90);
  });
  it("is zero for an empty week", () => {
    expect(weekTotals([]).completionPct).toBe(0);
  });
});
