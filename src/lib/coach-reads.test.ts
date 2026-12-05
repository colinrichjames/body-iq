import { describe, expect, it } from "vitest";
import { parseIntent } from "./coach-chat";
import { afterSessionReply, fuelLeftReply, injuryReply, longRunReply, macroIn, planReply, raceReadyReply, stalledReply, weekAheadReply, type Sess } from "./coach-reads";

const sess = (o: Partial<Sess>): Sess => ({
  id: "s",
  title: "Run: Easy",
  sport: "run",
  status: "planned",
  workout_date: "2026-12-02",
  planned_duration_min: 40,
  actual_duration_min: null,
  planned_distance_km: null,
  distance_unit: "mi",
  structure: null,
  ...o,
});

describe("intents", () => {
  it.each([
    ["What's today's workout?", "today"],
    ["What does my training plan look like?", "plan"],
    ["Show my next 7 days", "week_ahead"],
    ["How much protein do I have left today?", "fuel_left"],
    ["What should I eat after my long run?", "fuel_after"],
    ["Should I go hard today?", "readiness"],
    ["Why has my bench stalled?", "stalled"],
    ["Am I ready for Alcatraz?", "race_ready"],
    ["Is my long run long enough?", "long_run"],
    ["my knee hurts", "injury"],
  ])("%s -> %s", (q, kind) => expect(parseIntent(q).kind).toBe(kind));
});

describe("reads", () => {
  it("macroIn", () => {
    expect(macroIn("protein left")).toBe("protein");
    expect(macroIn("how am i doing")).toBeNull();
  });
  it("protein left and over", () => {
    expect(fuelLeftReply("protein", 100, 160, ["x"]).text).toBe("60 g protein left today.");
    expect(fuelLeftReply("protein", 170, 160, []).text).toContain("10 g over");
    expect(fuelLeftReply("protein", 10, null, []).text).toContain("haven't set");
  });
  it("plan without a race", () => {
    expect(planReply({ today: "2026-12-02", phase: null, weekSessions: [], race: null, buildUp: null }).text).toContain("no race ahead");
  });
  it("week ahead lists rest days", () => {
    const r = weekAheadReply("2026-12-02", [sess({}), sess({ workout_date: "2026-12-04", title: "Run: Long" })]);
    expect(r.lines!.at(-1)).toMatch(/^Rest: /);
  });
  it("after-session sizes to the session and says when weight is unknown", () => {
    const r = afterSessionReply({ session: sess({ title: "Run: Long", planned_duration_min: 90 }), planned: true, remaining: { calories: 1500, protein: 100, carbs: 200 }, weightKg: 80 });
    expect(r.lines!.join(" ")).toContain("80-96 g");
    expect(afterSessionReply({ session: null, planned: false, remaining: { calories: null, protein: null, carbs: null }, weightKg: null }).text).toContain("don't see");
  });
  it("won't judge readiness or long runs on thin data", () => {
    const race = { name: "R", race_date: "2027-03-14", race_type: "half_marathon" as const, priority: "A" as const };
    expect(raceReadyReply({ today: "2026-12-02", race, sessions: [], phaseText: null }).text).toContain("can't call it");
    expect(longRunReply({ today: "2026-12-02", race, sessions: [], scheduled: null }).text).toContain("can't judge");
  });
  it("stalled: thin data, and a flat top weight", () => {
    expect(stalledReply("Bench Press", "bench", []).text).toContain("can't tell");
    const s = (date: string, weight: number) => ({ date, sets: [{ weight, reps: 5, rpe: 9, skipped: false }] });
    const r = stalledReply("Bench Press", "bench", [s("2026-12-01", 185), s("2026-11-24", 185), s("2026-11-17", 185)]);
    expect(r.text).toContain("has stalled");
    expect(r.lines!.join(" ")).toContain("RPE 9");
  });
  it("injury stays in plain voice and points to a professional", () => {
    const r = injuryReply(true);
    expect(r.lines!.join(" ")).toMatch(/doctor or physiotherapist/);
    expect(r.lines!.join(" ")).toContain("Nothing changes unless you confirm");
  });
});
