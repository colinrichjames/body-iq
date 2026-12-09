import { describe, expect, it } from "vitest";
import { generateSeason, sanitizeSeasonPrefs, type SeasonRace } from "./season";
import { legsClashes } from "./plan-notes";
import { BASE_TEMPLATE, BUILD_TEMPLATE, colinSetup } from "./season-setup";
import { addDays, weekdayIndex } from "./dates";

const races = [
  { id: "h", name: "HYROX Vancouver", date: "2026-12-19", type: "hyrox_doubles", priority: "B" },
  { id: "a", name: "Escape from Alcatraz", date: "2027-06-06", type: "triathlon_70_3", priority: "A" },
  { id: "f", name: "Ironman France", date: "2027-09-12", type: "triathlon_140_6", priority: "A" },
] as SeasonRace[];
const prefs = sanitizeSeasonPrefs({ maxHours: 20, ...colinSetup() });
const plan = generateSeason({ races, today: "2026-12-08", prefs });
const week = (start: string) => plan.sessions.filter((s) => s.workout_date >= start && s.workout_date <= addDays(start, 6));
const dow = (d: string) => weekdayIndex(d);
const season = plan.sessions.filter((s) => s.workout_date >= "2027-01-04" && !s.title.startsWith("RACE"));

describe("Colin's season setup", () => {
  it("follows his phase blocks", () => {
    const ph = (d: string) => plan.weeks.find((w) => w.weekStart === d)?.phase;
    expect([ph("2027-01-04"), ph("2027-02-22"), ph("2027-03-01"), ph("2027-04-19"), ph("2027-04-26"), ph("2027-06-07"), ph("2027-06-14"), ph("2027-06-21"), ph("2027-08-23"), ph("2027-09-06")]).toEqual(["base", "base", "build", "build", "peak", "recovery", "recovery", "build", "taper", "race"]);
  });
  it("swims only on pool days and never on Monday", () => {
    for (const s of season.filter((x) => x.sport === "swim")) expect([1, 3, 5, 6]).toContain(dow(s.workout_date));
  });
  it("Monday is strength only", () => {
    for (const s of season.filter((x) => dow(x.workout_date) === 0)) expect(s.sport).toBe("strength");
  });
  it("Saturday is the long ride and Sunday the long run in training weeks", () => {
    for (const start of ["2027-01-04", "2027-03-08", "2027-07-05"]) {
      const w = week(start);
      expect(w.some((s) => s.title === "Bike: Long" && dow(s.workout_date) === 5)).toBe(true);
      expect(w.some((s) => s.title === "Run: Long" && dow(s.workout_date) === 6)).toBe(true);
    }
  });
  it("Base uses the heavy five-day gym template, France Build the three-day one", () => {
    const gym = (start: string) => week(start).filter((s) => s.sport === "strength").map((s) => [dow(s.workout_date), s.title.replace("Strength: ", "")]);
    expect(gym("2027-01-04")).toEqual([[0, "Push"], [1, "Pull"], [2, "Legs"], [3, "Push"], [4, "Pull"]]);
    expect(gym("2027-07-05")).toEqual([[0, "Push"], [2, "Legs"], [4, "Pull"]]);
  });
  it("Build and Peak gym is 30-40 minutes and nothing goes to failure", () => {
    for (const s of season.filter((x) => x.sport === "strength" && ["build", "peak"].includes(x.phase))) {
      expect(s.planned_duration_min!).toBeLessThanOrEqual(40);
      expect(s.planned_duration_min!).toBeGreaterThanOrEqual(25);
      expect(s.description).toMatch(/short of failure/);
    }
  });
  it("taper has one or two light gym sessions and race week has none", () => {
    for (const start of ["2027-05-24", "2027-08-23", "2027-08-30"]) {
      const n = week(start).filter((s) => s.sport === "strength").length;
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(2);
    }
    for (const start of ["2027-05-31", "2027-09-06"]) expect(week(start).filter((s) => s.sport === "strength")).toEqual([]);
  });
  it("never places a gym session after an evening swim, and gym before the swim is full length", () => {
    const days = [...new Set(season.map((x) => x.workout_date))].filter((d) => dow(d) < 5);
    for (const d of days) {
      const list = season.filter((x) => x.workout_date === d);
      const swim = list.find((x) => x.sport === "swim");
      if (!swim) continue;
      const order = list.map((x) => x.slot);
      const gyms = list.filter((x) => x.sport === "strength");
      for (const g of gyms) {
        expect(g.slot === "am" && swim.slot === "pm").toBe(true);
        expect(g.purpose).toMatch(/before the swim/);
      }
      void order;
    }
    // Base Tuesday Pull and Thursday Push are full-length again.
    const base = week("2027-01-04").filter((x) => x.sport === "strength");
    expect(base.find((x) => dow(x.workout_date) === 1)!.planned_duration_min).toBeGreaterThanOrEqual(40);
    expect(base.find((x) => dow(x.workout_date) === 3)!.planned_duration_min).toBeGreaterThanOrEqual(40);
  });
  it("the weekend swim comes before the Sunday long run", () => {
    for (const start of ["2027-01-04", "2027-03-08", "2027-07-05"]) {
      const sun = week(start).filter((x) => dow(x.workout_date) === 6);
      expect(sun.map((x) => x.sport)).toEqual(["swim", "run"]);
      expect(sun[0].slot).toBe("am");
    }
  });
  it("Wednesday's bike is Zone 2 in Build and Peak, with quality bike work inside the Saturday long ride", () => {
    for (const start of ["2027-03-08", "2027-04-26", "2027-07-05", "2027-08-16"]) {
      const wed = week(start).find((x) => x.sport === "bike" && dow(x.workout_date) === 2)!;
      expect(wed.title).toBe("Bike: Easy Zone 2");
      const long = week(start).find((x) => x.title === "Bike: Long")!;
      expect(JSON.stringify(long.structure)).toMatch(/Race-effort blocks/);
    }
  });
  it("no legs within 48 hours before a key session in any template", () => {
    expect([...legsClashes(BASE_TEMPLATE, "Base: "), ...legsClashes(BUILD_TEMPLATE, "Build: ")]).toEqual([]);
  });
  it("catches a legs clash", () => {
    const t = structuredClone(BASE_TEMPLATE);
    t.days[4].am = { kind: "legs" };
    expect(legsClashes(t).length).toBeGreaterThan(0);
  });
  it("the Aug 16 peak week is about 15h25 with a 5:30 long ride and a 2:30 long run", () => {
    const w = week("2027-08-16");
    const total = w.reduce((n, x) => n + (x.planned_duration_min ?? 0), 0);
    expect(total).toBe(15 * 60 + 25);
    expect(w.find((x) => x.title === "Bike: Long")!.planned_duration_min).toBe(330);
    expect(w.find((x) => x.title === "Run: Long")!.planned_duration_min).toBe(150);
  });
  it("gym time stays inside the weekly cap", () => {
    for (const w of plan.weeks.filter((x) => x.weekStart >= "2027-01-04")) {
      const mins = week(w.weekStart).reduce((n, s) => n + (s.planned_duration_min ?? 0), 0);
      expect(mins).toBeLessThanOrEqual(20 * 60);
    }
  });
  it("a swim slot off a pool day, or cardio on Monday, is dropped with a reason", () => {
    const p = sanitizeSeasonPrefs({ ...prefs, template: { ...BASE_TEMPLATE, days: BASE_TEMPLATE.days.map((d, i) => (i === 0 ? { am: { kind: "run" }, pm: null } : i === 2 ? { am: { kind: "swim" }, pm: null } : d)) } });
    const pl = generateSeason({ races, today: "2026-12-08", prefs: p });
    expect(pl.notes.some((n) => n.note.kind === "unplaced" && n.note.dow === 0 && n.note.why?.includes("recovery"))).toBe(true);
    expect(pl.notes.some((n) => n.note.kind === "unplaced" && n.note.dow === 2 && n.note.why?.includes("pool"))).toBe(true);
  });
});
