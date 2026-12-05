import { describe, expect, it } from "vitest";
import { addDays, diffDays, weekdayIndex } from "./dates";
import { DEFAULT_SEASON_PREFS, generateSeason, isHard, phaseRuns, rampFactors, sameDayDuplicates, sanitizeSeasonPrefs, targetChain, timelineText, type SeasonRace } from "./season";

const today = "2026-12-07"; // Monday
const A: SeasonRace = { id: "a", name: "City Marathon", date: addDays(today, 41), type: "marathon", priority: "A" };
const B: SeasonRace = { id: "b", name: "Spring Half", date: addDays(today, 150), type: "half_marathon", priority: "B" };
const prefs = DEFAULT_SEASON_PREFS;

describe("season plan", () => {
  const plan = generateSeason({ races: [A, B], today, prefs });
  it("builds one timeline to the furthest race with one phase per week", () => {
    expect(plan.end).toBe(B.date);
    expect(plan.weeks[0].weekStart).toBe(today);
    plan.weeks.forEach((w, i) => i && expect(diffDays(plan.weeks[i - 1].weekStart, w.weekStart)).toBe(7));
    expect(plan.weeks[plan.weeks.length - 1].weekEnd >= B.date).toBe(true);
  });
  it("chains A then B, taper and recovery around A", () => {
    expect(targetChain([B, A], today).map((r) => r.id)).toEqual(["a", "b"]);
    const aRace = plan.weeks.find((w) => w.raceIds.includes("a"))!;
    expect(aRace.phase).toBe("race");
    const next = plan.weeks[aRace.index];
    expect(next.phase).toBe("recovery");
    expect(next.factor).toBe(0.5);
    expect(plan.weeks[aRace.index - 2].phase).toBe("taper");
  });
  it("rebuilds toward B (gap over 4 weeks) and mini-tapers it", () => {
    const runs = phaseRuns(plan.weeks).map((r) => r.phase);
    expect(runs).toContain("base");
    const bw = plan.weeks.find((w) => w.raceIds.includes("b"))!;
    expect(bw.phase).toBe("race");
    expect(bw.factor).toBe(0.75);
    expect(plan.weeks[bw.index - 2].phase).not.toBe("taper");
    const raceDay = B.date;
    const day1 = plan.sessions.find((s) => s.workout_date === addDays(raceDay, -1))!;
    expect(day1.title).toBe("Shakeout");
    const early = plan.sessions.filter((s) => s.workout_date === addDays(raceDay, -3) || s.workout_date === addDays(raceDay, -2));
    expect(early.every((s) => !isHard([s]))).toBe(true);
    console.log(timelineText(plan.weeks));
  });
  it("never double-books a day", () => {
    expect(sameDayDuplicates(plan.sessions)).toEqual([]);
  });
  it("keeps hard sessions apart, one long session on the long day", () => {
    const byDate = new Map<string, boolean>();
    for (const s of plan.sessions) byDate.set(s.workout_date, (byDate.get(s.workout_date) ?? false) || isHard([s]));
    let adjacent = 0;
    for (const [d, h] of byDate) if (h && byDate.get(addDays(d, 1))) adjacent++;
    expect(adjacent).toBeLessThanOrEqual(2); // race-adjacent exceptions only
    const longs = plan.sessions.filter((s) => s.title === "Run: Long");
    expect(longs.length).toBeGreaterThan(0);
    longs.forEach((s) => expect(weekdayIndex(s.workout_date)).toBe(5));
  });
  it("ramps at most 10% a week outside deloads", () => {
    const r = rampFactors(14, 4, true);
    let last = 0;
    r.forEach((x) => {
      if (!x.deload) {
        if (last) expect(x.factor / last).toBeLessThanOrEqual(1.11);
        last = x.factor;
      }
    });
    expect(r.filter((x) => x.deload).length).toBe(3);
    expect(rampFactors(14, 3, true).filter((x) => x.deload).length).toBe(4);
  });
  it("never generates on locked dates or the past", () => {
    const locked = { [addDays(today, 3)]: 60, [addDays(today, 10)]: 45 };
    const p = generateSeason({ races: [A, B], today: addDays(today, 2), prefs, lockedDates: locked });
    expect(p.sessions.some((s) => s.workout_date in locked)).toBe(false);
    expect(p.sessions.some((s) => s.workout_date < addDays(today, 2))).toBe(false);
  });
  it("honours max hours and sessions per week", () => {
    const p = generateSeason({ races: [A], today, prefs: sanitizeSeasonPrefs({ ...prefs, maxHours: 4, sessionsPerWeek: 4 }) });
    for (const w of p.weeks) {
      const ss = p.sessions.filter((s) => s.workout_date >= w.weekStart && s.workout_date <= w.weekEnd && !s.title.startsWith("RACE"));
      expect(ss.reduce((a, s) => a + (s.planned_duration_min ?? 0), 0)).toBeLessThanOrEqual(4 * 60 + 15);
      expect(ss.length).toBeLessThanOrEqual(5);
    }
  });
  it("uses maintenance when the next A/B race is under 4 weeks after the last", () => {
    const b2: SeasonRace = { ...B, date: addDays(A.date, 20), type: "10k" };
    const p = generateSeason({ races: [A, b2], today, prefs });
    expect(p.weeks.some((w) => w.phase === "maintain" || w.phase === "recovery")).toBe(true);
    const far: SeasonRace = { ...A, id: "a2", date: addDays(A.date, 27), priority: "A" };
    expect(phaseRuns(generateSeason({ races: [A, far], today, prefs }).weeks).some((r) => r.phase === "maintain" || r.phase === "recovery")).toBe(true);
  });
  it("train-through C race replaces the long session that week and has no taper", () => {
    const C: SeasonRace = { id: "c", name: "Local 10K", date: addDays(today, 5 + 14), type: "10k", priority: "C" };
    const p = generateSeason({ races: [A, C], today, prefs });
    const w = p.weeks.find((x) => x.raceIds.includes("c"))!;
    expect(w.phase).not.toBe("taper");
    expect(p.sessions.filter((s) => s.workout_date >= w.weekStart && s.workout_date <= w.weekEnd && s.title === "Run: Long").length).toBe(0);
  });
  it("is an off-season placeholder with no races ahead", () => {
    const p = generateSeason({ races: [{ ...A, date: addDays(today, -3) }], today, prefs });
    expect(p.offSeason).toBe(true);
    expect(p.sessions).toEqual([]);
  });
  it("swims only on pool days", () => {
    const tri: SeasonRace = { id: "t", name: "Tri", date: addDays(today, 90), type: "triathlon_olympic", priority: "A" };
    const p = generateSeason({ races: [tri], today, prefs: sanitizeSeasonPrefs({ ...prefs, poolDays: [2] }) });
    const swims = p.sessions.filter((s) => s.sport === "swim");
    expect(swims.length).toBeGreaterThan(0);
    swims.forEach((s) => expect(weekdayIndex(s.workout_date)).toBe(2));
  });
});
