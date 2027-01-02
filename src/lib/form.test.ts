import { describe, expect, it } from "vitest";
import { confidence, formHeadline, formSeries, formState, loadSpike, phaseBands, weekly, type LoadWorkout } from "./form";

const T = "2027-01-01";
const d = (n: number) => new Date(Date.UTC(2027, 0, 1) + n * 86400000).toISOString().slice(0, 10);
const w = (n: number, o: Partial<LoadWorkout> = {}): LoadWorkout => ({ workout_date: d(n), status: "completed", sport: "run", title: "Easy run", rpe: 5, actual_duration_min: 60, planned_duration_min: 60, ...o });
const every = (from: number, to: number, o: Partial<LoadWorkout> = {}) => Array.from({ length: to - from + 1 }, (_, i) => w(from + i, o));

describe("formSeries", () => {
  it("is empty with nothing completed", () => {
    expect(formSeries([], T, d(-10), d(0))).toEqual([]);
    expect(formSeries([w(3, { status: "planned" })], T, d(-10), d(5))).toEqual([]);
  });
  it("fatigue reacts faster than fitness, so a hard block pushes form negative", () => {
    const s = formSeries(every(-30, 0), T, d(-30), d(0));
    const last = s[s.length - 1];
    expect(last.atl).toBeGreaterThan(last.ctl);
    expect(last.tsb).toBeLessThan(0);
    expect(last.tsb).toBe(Math.round((last.ctl - last.atl) * 10) / 10);
  });
  it("resting lets form recover, and days after today are projected from the plan", () => {
    const s = formSeries([...every(-30, 0), w(3, { status: "planned" })], T, d(-2), d(5));
    expect(s.filter((x) => x.projected).map((x) => x.day)).toEqual([d(1), d(2), d(3), d(4), d(5)]);
    const rest = s.filter((x) => x.projected);
    expect(rest[1].tsb).toBeGreaterThan(s.find((x) => x.day === d(0))!.tsb);
    expect(rest.find((x) => x.day === d(3))!.load).toBeGreaterThan(0);
  });
  it("a skipped or future completed row adds nothing", () => {
    const s = formSeries([w(-5), w(-3, { status: "skipped" })], T, d(-5), d(-2));
    expect(s.find((x) => x.day === d(-3))!.load).toBe(0);
  });
  it("uses a logged RPE over the assumed one", () => {
    const hard = formSeries([w(0, { rpe: 9 })], T, d(0), d(0))[0];
    const easy = formSeries([w(0, { rpe: 3 })], T, d(0), d(0))[0];
    expect(hard.load).toBe(540);
    expect(easy.load).toBe(180);
  });
});

describe("form words", () => {
  it("states", () => {
    expect([10, 2, -12, -30].map(formState)).toEqual(["fresh", "steady", "loaded", "overreached"]);
  });
  it("leads with the number and what it means", () => {
    expect(formHeadline(5.6)).toBe("Fresh +5.6. Good week to absorb load.");
    expect(formHeadline(8, "taper")).toMatch(/taper should land/);
    expect(formHeadline(-14, "build")).toMatch(/^Loaded -14\. Expected in build/);
    expect(formHeadline(-14, "base")).toMatch(/carrying fatigue/);
    expect(formHeadline(-31)).toMatch(/^Deep fatigue -31\. Back off/);
    expect(formHeadline(0)).toMatch(/^Balanced 0\./);
  });
});

describe("loadSpike", () => {
  it("flags a week more than 30% over the prior 3-week average", () => {
    const s = formSeries([...every(-27, -7, { rpe: 5, actual_duration_min: 30 }), ...every(-6, 0, { rpe: 7, actual_duration_min: 90 })], T, d(-27), d(0));
    const sp = loadSpike(s, T)!;
    expect(sp.pct).toBeGreaterThan(30);
    expect(sp.last7).toBeGreaterThan(sp.avgPrior);
  });
  it("is quiet for a steady block and for tiny loads", () => {
    expect(loadSpike(formSeries(every(-27, 0), T, d(-27), d(0)), T)).toBeNull();
    expect(loadSpike(formSeries([w(-1, { actual_duration_min: 10 })], T, d(-27), d(0)), T)).toBeNull();
  });
});

describe("weekly and bands", () => {
  it("groups by Monday week and marks a fully future week projected", () => {
    const s = formSeries([...every(-20, 0), w(8, { status: "planned" })], T, d(-20), d(10));
    const wk = weekly(s);
    expect(wk.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.weekStart))).toBe(true);
    expect(wk[wk.length - 1].projected).toBe(true);
    expect(wk[0].load).toBeGreaterThan(0);
  });
  it("merges neighbouring weeks of one phase", () => {
    const b = phaseBands([
      { weekStart: "2027-01-11", weekEnd: "2027-01-17", phase: "build" },
      { weekStart: "2027-01-04", weekEnd: "2027-01-10", phase: "build" },
      { weekStart: "2027-01-18", weekEnd: "2027-01-24", phase: "taper" },
    ]);
    expect(b).toEqual([{ from: "2027-01-04", to: "2027-01-17", phase: "build" }, { from: "2027-01-18", to: "2027-01-24", phase: "taper" }]);
  });
});

describe("confidence", () => {
  it("low with little history, medium with assumed RPE, high with a long rated history", () => {
    expect(confidence([], T).level).toBe("low");
    expect(confidence(every(-5, 0), T).level).toBe("low");
    expect(confidence(every(-30, 0, { rpe: null }), T).level).toBe("medium");
    const hi = confidence(every(-60, 0), T);
    expect(hi.level).toBe("high");
    expect(hi.reason).toMatch(/100% of sessions/);
  });
});
