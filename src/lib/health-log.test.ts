import { describe, expect, it } from "vitest";
import { computeReadiness, mergeCheckins, readinessSentence } from "./readiness";
import { parseCheckinMore } from "./checkin";
import { adjKey, illnessAdvice, suggestAdjustments, type AdjSession } from "./adjust";
import { byPhase, healthTrends, highlights, loadTrend, trendOf } from "./trends";
import { guard, weeklyLossPct } from "./guardrails";
import type { DailyHealth, HealthDay, RecoveryCheckin } from "./types";

const d = (n: number) => new Date(Date.UTC(2026, 11, 31) - n * 86400000).toISOString().slice(0, 10);
const day = (n: number, over: Partial<HealthDay> = {}): HealthDay => ({ user_id: "u", day: d(n), sleep_seconds: 7.5 * 3600, sleep_score: null, hrv_ms: 60, resting_hr: 50, body_battery_max: null, body_battery_min: null, stress_avg: null, steps: null, ...over });
const form = (o: Record<string, string | string[]>) => ({ get: (k: string) => (typeof o[k] === "string" ? (o[k] as string) : null), getAll: (k: string) => (Array.isArray(o[k]) ? (o[k] as string[]) : []) });
const week = (over: Partial<HealthDay> = {}) => [day(0, over), ...[1, 2, 3, 4, 5, 6, 7].map((n) => day(n))];

describe("readiness with the health log", () => {
  it("fatigue, stress and mood each add a flag", () => {
    const r = computeReadiness(week({ fatigue: 4, stress_felt: 4, mood: 2 }))!;
    expect(r.status).toBe("amber");
    expect(r.reasons.join(" ")).toMatch(/Fatigue 4/);
    expect(r.reasons.join(" ")).toMatch(/Stress 4/);
  });
  it("a fever is red on its own, mild symptoms are amber", () => {
    expect(computeReadiness(week({ illness: 2 }))!.status).toBe("red");
    expect(computeReadiness(week({ illness: 1 }))!.status).toBe("amber");
    expect(computeReadiness(week({ illness: 2 }))!.illness).toBe(2);
  });
  it("explains itself in one sentence", () => {
    const r = computeReadiness(week({ sleep_seconds: 5 * 3600, hrv_ms: 40 }))!;
    expect(r.sentence).toMatch(/^Red: slept 5\.0 h and hrv 40 ms/i);
    expect(readinessSentence("green", [])).toMatch(/Green/);
  });
  it("a manual HRV and resting HR fill in when the watch has none, and the watch wins when it has them", () => {
    const watch: DailyHealth[] = [{ ...day(0), hrv_ms: null, resting_hr: null } as DailyHealth, { ...day(1) } as DailyHealth];
    const c: RecoveryCheckin[] = [{ day: d(0), sleep_hours: null, soreness: null, energy: null, rhr: 48, hrv_ms: 70, fatigue: 2 }, { day: d(1), sleep_hours: null, soreness: null, energy: null, rhr: 99, hrv_ms: 9 }];
    const m = mergeCheckins(watch, c);
    expect(m[0].hrv_ms).toBe(70);
    expect(m[0].resting_hr).toBe(48);
    expect(m[0].fatigue).toBe(2);
    expect(m[1].hrv_ms).toBe(60);
  });
});

describe("parseCheckinMore", () => {
  it("reads the optional answers and says whether any were given", () => {
    const r = parseCheckinMore(form({ rhr: "48", hrv_ms: "65", fatigue: "3", illness: "1", weight_lb: "182.46", soreness_areas: ["legs", "hips", "nope"] }));
    expect(r).toEqual({ any: true, value: { rhr: 48, hrv_ms: 65, soreness_areas: ["legs", "hips"], fatigue: 3, mood: null, stress: null, illness: 1, weight_lb: 182.5 } });
  });
  it("blank is fine and not 'any'", () => {
    expect(parseCheckinMore(form({}))).toMatchObject({ any: false });
  });
  it("rejects values that make no sense", () => {
    expect(parseCheckinMore(form({ rhr: "5" }))).toHaveProperty("error");
    expect(parseCheckinMore(form({ mood: "9" }))).toHaveProperty("error");
    expect(parseCheckinMore(form({ weight_lb: "20" }))).toHaveProperty("error");
    expect(parseCheckinMore(form({ hrv_ms: "abc" }))).toHaveProperty("error");
  });
});

const S = (id: string, over: Partial<AdjSession> = {}): AdjSession => ({ id, title: id, sport: "run", minutes: 80, status: "planned", hard: false, long: false, ...over });
const base = { day: d(0), sleepH: 7.5, nextDayFree: true, dismissed: [] as string[] };
const ready = (over: Partial<HealthDay>) => computeReadiness(week(over))!;

describe("suggestAdjustments", () => {
  it("green: proceed, nothing to apply", () => {
    const a = suggestAdjustments({ ...base, readiness: ready({}), sessions: [S("Run")] });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ kind: "proceed", apply: false });
  });
  it("amber with a hard session: trim to three quarters, and fuel advice on a long one", () => {
    const a = suggestAdjustments({ ...base, readiness: ready({ sleep_seconds: 6 * 3600, soreness: 4 }), sessions: [S("Intervals", { hard: true }), S("Long ride", { long: true, minutes: 180 })] });
    expect(a.find((x) => x.kind === "trim")).toMatchObject({ text: "Trim Intervals to 60 min", apply: true });
    expect(a.find((x) => x.kind === "fuel")?.apply).toBe(false);
  });
  it("red with a hard session moves it to tomorrow if tomorrow is free, else trims", () => {
    const r = ready({ sleep_seconds: 5 * 3600, hrv_ms: 40 });
    expect(suggestAdjustments({ ...base, readiness: r, sessions: [S("Intervals", { hard: true })] })[0].kind).toBe("swap");
    expect(suggestAdjustments({ ...base, nextDayFree: false, readiness: r, sessions: [S("Intervals", { hard: true })] })[0].kind).toBe("trim");
  });
  it("a fever skips today's sessions and nothing else", () => {
    const a = suggestAdjustments({ ...base, readiness: ready({ illness: 2 }), sessions: [S("A"), S("B")] });
    expect(a.map((x) => x.kind)).toEqual(["skip", "skip"]);
  });
  it("mild symptoms trim, short sleep adds an earlier bedtime", () => {
    expect(suggestAdjustments({ ...base, readiness: ready({ illness: 1 }), sessions: [S("A")] })[0].kind).toBe("trim");
    const b = suggestAdjustments({ ...base, sleepH: 5.5, wakeMin: 5 * 60, readiness: ready({ sleep_seconds: 5.5 * 3600 }), sessions: [S("A")] });
    expect(b.find((x) => x.kind === "bed")?.text).toBe("Lights out by 9:00 PM tonight");
  });
  it("a dismissed suggestion stays dismissed, and finished sessions are left alone", () => {
    const r = ready({ illness: 2 });
    const a = suggestAdjustments({ ...base, readiness: r, dismissed: [adjKey(d(0), "skip", "A")], sessions: [S("A"), S("B", { status: "completed" })] });
    expect(a).toEqual([]);
  });
});

describe("illnessAdvice", () => {
  it("tells you to rest and see a clinician, and never diagnoses", () => {
    const t = illnessAdvice(2).join(" ");
    expect(t).toMatch(/Rest today/);
    expect(t).toMatch(/clinician/);
    expect(t).toMatch(/can't tell what is wrong/);
    expect(illnessAdvice(0)).toEqual([]);
  });
});

describe("trends", () => {
  const rows = [...Array(28)].map((_, n) => day(n, { sleep_seconds: (n < 7 ? 6.5 : 7.5) * 3600, resting_hr: n < 7 ? 55 : 50 }));
  it("compares the last 7 days with the 21 before", () => {
    const t = healthTrends(rows, [], d(0));
    expect(t.find((x) => x.key === "sleep")).toMatchObject({ last7: 6.5, prior: 7.5, delta: -1 });
    expect(t.find((x) => x.key === "weight")?.last7).toBeNull();
  });
  it("highlights only what moved, at most five lines", () => {
    const lines = highlights(healthTrends(rows, [{ day: d(0), v: 180 }, { day: d(10), v: 183 }], d(0)), null);
    expect(lines.join("|")).toMatch(/Sleep is down 1 h/);
    expect(lines.join("|")).toMatch(/Resting HR is 5 bpm above/);
    expect(lines.join("|")).toMatch(/Weight is down 3 lb/);
    expect(lines.length).toBeLessThanOrEqual(5);
    expect(highlights(healthTrends([day(0)], [], d(0)), null)).toEqual([]);
  });
  it("flags a load jump of more than 30%", () => {
    const done = [{ day: d(1), min: 300 }, { day: d(10), min: 120 }, { day: d(17), min: 120 }, { day: d(24), min: 120 }];
    const l = loadTrend(done, d(0));
    expect(l).toMatchObject({ last7Min: 300, avg28Min: 120, pctVsAvg: 150, rampFlag: true });
    expect(highlights([], l)[0]).toMatch(/up 150%/);
    expect(loadTrend([], d(0)).rampFlag).toBe(false);
  });
  it("averages by phase", () => {
    const pts = [{ day: d(0), v: 7 }, { day: d(1), v: 8 }, { day: d(2), v: 6 }];
    expect(byPhase(pts, (x) => (x === d(2) ? "Base" : "Build"))).toEqual([{ phase: "Build", avg: 7.5, days: 2 }, { phase: "Base", avg: 6, days: 1 }]);
    expect(trendOf("x", "X", "u", [], d(0)).last7).toBeNull();
  });
});

describe("fat-loss guardrails", () => {
  const ok = { phase: "base", dayType: "rest", hasDeficit: true, bodyFatPct: 18, weights: [], completionPct7: 90, plannedSessions7: 5 };
  it("allows a small deficit only on rest or light days in Base", () => {
    expect(guard(ok, d(0)).deficitOk).toBe(true);
    expect(guard({ ...ok, dayType: "long" }, d(0)).deficitOk).toBe(false);
    for (const phase of ["build", "peak", "taper", "race"]) expect(guard({ ...ok, phase }, d(0)).reasons[0]).toMatch(/No deficit/);
  });
  it("never at or below 10% body fat", () => {
    expect(guard({ ...ok, bodyFatPct: 10 }, d(0))).toMatchObject({ deficitOk: false });
    expect(guard({ ...ok, bodyFatPct: 10.1 }, d(0)).deficitOk).toBe(true);
  });
  it("tells you to eat more when weight drops fast", () => {
    const weights = [{ day: d(0), weight_lb: 178 }, { day: d(1), weight_lb: 178 }, { day: d(7), weight_lb: 182 }, { day: d(8), weight_lb: 182 }];
    expect(weeklyLossPct(weights, d(0))).toBe(2.2);
    expect(guard({ ...ok, weights }, d(0)).eatMore[0]).toMatch(/Eat more/);
    expect(guard({ ...ok, weights: [{ day: d(0), weight_lb: 181.5 }, { day: d(7), weight_lb: 182 }] }, d(0)).eatMore).toEqual([]);
  });
  it("tells you to eat more when sessions fade, only with a deficit running", () => {
    expect(guard({ ...ok, completionPct7: 40 }, d(0)).eatMore[0]).toMatch(/sessions fade/);
    expect(guard({ ...ok, hasDeficit: false, completionPct7: 40 }, d(0)).eatMore).toEqual([]);
    expect(weeklyLossPct([], d(0))).toBeNull();
  });
});
