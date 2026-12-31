import { describe, expect, it, vi } from "vitest";

const run = vi.fn();
const cached = vi.fn();
vi.mock("./run", () => ({ runAi: (...a: unknown[]) => run(...a), cachedAi: (i: { make: () => Promise<unknown> }) => cached(i) }));
vi.mock("./weekly-data", () => ({
  loadWeekFacts: async () => ({ week: { start: "a", end: "b" }, sessions: { due: 6, done: 2, skipped: 1, minutes: 90 }, fuel: { loggedDays: 6, avgCalories: 2000, calorieTarget: null, proteinHitDays: 0, proteinLoggedDays: 0 }, sleep: { nights: 0, avgHours: null }, recovery: { lowDays: 0 }, weight: { changePct: null }, load: { last7Min: 0, avg28Min: 0, pctVsAvg: null, rampFlag: false } }),
}));
import { loadWeeklyReview } from "./weekly-run";

const db = {} as never;

describe("loadWeeklyReview", () => {
  it("uses the model's wording through the cache, on the pro tier, and marks it AI", async () => {
    cached.mockImplementationOnce(async (i: { make: () => Promise<unknown> }) => {
      run.mockResolvedValueOnce({ ok: true, text: "{}", model: "p" });
      await i.make();
      return { text: JSON.stringify({ summary: "Thin week: 2 of 6 done.", insights: [{ id: "completion", finding: "2 of 6 done.", why: "Adjust the plan." }] }), cached: false };
    });
    const r = await loadWeeklyReview(db, "u", "2026-12-28");
    expect(r?.ai).toBe(true);
    expect(r?.summary).toBe("Thin week: 2 of 6 done.");
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ feature: "weekly_review", tier: "pro", json: true }));
  });
  it("falls back to the app's own review when the AI is unavailable", async () => {
    cached.mockResolvedValueOnce(null);
    const r = await loadWeeklyReview(db, "u", "2026-12-28");
    expect(r?.ai).toBe(false);
    expect(r?.insights[0].id).toBe("completion");
    expect(r?.summary).toMatch(/2 of 6 sessions done/);
  });
  it("falls back when the model sends junk", async () => {
    cached.mockResolvedValueOnce({ text: "nope", cached: true });
    expect((await loadWeeklyReview(db, "u", "2026-12-28"))?.ai).toBe(false);
  });
});
