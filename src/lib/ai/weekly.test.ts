import { describe, expect, it } from "vitest";
import { candidates, hasData, parseWeekly, plainSummary, weeklyPrompt, WEEKLY_SYSTEM, type WeekFacts } from "./weekly";

const F = (o: Partial<WeekFacts> = {}): WeekFacts => ({
  week: { start: "2026-12-21", end: "2026-12-27" },
  sessions: { due: 6, done: 6, skipped: 0, minutes: 420 },
  fuel: { loggedDays: 6, avgCalories: 2600, calorieTarget: 2700, proteinHitDays: 5, proteinLoggedDays: 6 },
  sleep: { nights: 6, avgHours: 7.4 },
  recovery: { lowDays: 1 },
  weight: { changePct: -0.3 },
  load: { last7Min: 420, avg28Min: 400, pctVsAvg: 5, rampFlag: false },
  ...o,
});

describe("candidates", () => {
  it("a clean week gets one 'solid' note and no warnings", () => {
    const c = candidates(F());
    expect(c.map((x) => x.id)).toEqual(["solid"]);
  });
  it("flags what went wrong, most important first, never more than three", () => {
    const c = candidates(F({ sessions: { due: 6, done: 2, skipped: 2, minutes: 120 }, sleep: { nights: 5, avgHours: 6.1 }, weight: { changePct: -2.1 }, recovery: { lowDays: 4 }, fuel: { loggedDays: 2, avgCalories: 2000, calorieTarget: 2700, proteinHitDays: 0, proteinLoggedDays: 2 } }));
    expect(c).toHaveLength(3);
    expect(c.map((x) => x.id)).toEqual(["weight", "recovery", "completion"]);
    expect(c[0].finding).toBe("Weight fell 2.1% this week.");
  });
  it("each insight has one action that links to a page in the app", () => {
    for (const x of candidates(F({ sessions: { due: 4, done: 1, skipped: 0, minutes: 50 } }))) expect(x.action.href).toMatch(/^\//);
  });
  it("needs real data behind a flag", () => {
    expect(candidates(F({ sessions: { due: 1, done: 0, skipped: 0, minutes: 0 }, sleep: { nights: 2, avgHours: 5 }, fuel: { loggedDays: 6, avgCalories: 1, calorieTarget: null, proteinHitDays: 0, proteinLoggedDays: 0 } })).map((x) => x.id)).toEqual([]);
  });
  it("hasData and plainSummary", () => {
    expect(hasData(F({ sessions: { due: 0, done: 0, skipped: 0, minutes: 0 }, fuel: { loggedDays: 0, avgCalories: null, calorieTarget: null, proteinHitDays: 0, proteinLoggedDays: 0 }, sleep: { nights: 0, avgHours: null } }))).toBe(false);
    expect(plainSummary(F())).toBe("6 of 6 sessions done, food logged 6 of 7 days.");
  });
});

describe("parseWeekly", () => {
  const f = F({ sessions: { due: 6, done: 2, skipped: 2, minutes: 120 } });
  const c = candidates(f);
  it("keeps the model's wording when its numbers are the app's", () => {
    const raw = JSON.stringify({ summary: "A thin week: 2 of 6 sessions done.", insights: [{ id: "completion", finding: "2 of the 6 planned sessions got done.", why: "Change the plan with the misses." }] });
    const w = parseWeekly(raw, f, c)!;
    expect(w.summary).toBe("A thin week: 2 of 6 sessions done.");
    expect(w.insights[0].finding).toBe("2 of the 6 planned sessions got done.");
  });
  it("falls back to the app's words when the model invents a number", () => {
    const raw = JSON.stringify({ summary: "You did 9 sessions.", insights: [{ id: "completion", finding: "You finished 5 of 6.", why: "ok" }] });
    const w = parseWeekly(raw, f, c)!;
    expect(w.summary).toBe("");
    expect(w.insights[0].finding).toBe(c[0].finding);
    expect(w.insights[0].why).toBe("ok");
  });
  it("ignores ids it was not given and never adds insights", () => {
    const raw = JSON.stringify({ insights: [{ id: "made_up", finding: "x", why: "y" }, { id: "completion", finding: "a", why: "b" }, { id: "extra", finding: "c", why: "d" }] });
    expect(parseWeekly(raw, f, c)!.insights.map((i) => i.id)).toEqual(c.map((i) => i.id));
  });
  it("strips markdown and accepts fenced JSON; bad JSON is null", () => {
    const raw = "```json\n" + JSON.stringify({ summary: "**Good** week", insights: [] }) + "\n```";
    expect(parseWeekly(raw, f, c)!.summary).toBe("Good week");
    expect(parseWeekly("not json", f, c)).toBeNull();
  });
  it("the prompt carries only the facts and candidate ids, and the system prompt forbids new numbers", () => {
    expect(weeklyPrompt(f, c)).toContain('"id":"completion"');
    expect(WEEKLY_SYSTEM).toMatch(/keep every number exactly/);
  });
});
