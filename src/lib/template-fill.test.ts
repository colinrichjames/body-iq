import { describe, expect, it } from "vitest";
import { addDays, weekdayIndex } from "./dates";
import { generateSeason, sanitizeSeasonPrefs, type SeasonRace } from "./season";
import { pplPreset, type WeekTemplate } from "./week-template";

const TODAY = "2026-12-08";
const IRONMAN = "2027-09-05";
const HYROX = addDays(IRONMAN, -11);
const races: SeasonRace[] = [
  { id: "im", name: "Ironman France", date: IRONMAN, type: "triathlon_140_6", priority: "A" },
  { id: "hy", name: "HYROX Seattle", date: HYROX, type: "hyrox_single", priority: "B" },
];

/** Mon-Fri push/pull/legs/push/pull in the AM, Saturday long bike, Sunday long run. */
function fixtureTemplate(): WeekTemplate {
  const t = pplPreset();
  t.days[5].am = { kind: "bike", long: true };
  t.days[6].am = { kind: "run", long: true };
  return t;
}
const plan = (over: Record<string, unknown> = {}) => generateSeason({ races, today: TODAY, prefs: sanitizeSeasonPrefs({ template: fixtureTemplate(), maxHours: 14, ...over }) });
const inWeek = (p: ReturnType<typeof plan>, start: string) => p.sessions.filter((s) => s.workout_date >= start && s.workout_date <= addDays(start, 6));

describe("template fixture: Ironman France (A) + HYROX 11 days out (B)", () => {
  const p = plan();

  it("lays sessions on the template's days and halves only", () => {
    const allowed = new Set(["0:am", "1:am", "2:am", "3:am", "4:am", "5:am", "6:am"]);
    for (const s of p.sessions) {
      if (s.title.startsWith("RACE DAY") || s.title === "Shakeout") continue;
      expect(allowed.has(`${weekdayIndex(s.workout_date)}:${s.slot}`), `${s.workout_date} ${s.title}`).toBe(true);
    }
    expect(p.sessions.every((s) => s.title.startsWith("RACE DAY") || s.title === "Shakeout" || s.purpose)).toBe(true);
  });

  it("a Build week has the brick run and the long ride grows about 10% on the week before", () => {
    const builds = p.weeks.filter((w) => w.phase === "build");
    expect(builds.length).toBeGreaterThan(6);
    const longRide = (start: string) => inWeek(p, start).find((s) => s.title === "Bike: Long")?.planned_duration_min ?? 0;
    const brick = (start: string) => inWeek(p, start).some((s) => s.title.startsWith("Brick run"));
    let checked = 0;
    for (let i = 1; i < builds.length && checked < 3; i++) {
      const prev = builds[i - 1];
      const cur = builds[i];
      if (cur.note === "Deload week" || prev.note === "Deload week" || cur.weekStart !== addDays(prev.weekStart, 7)) continue;
      const a = longRide(prev.weekStart);
      const b = longRide(cur.weekStart);
      if (b >= 270) continue; // at the cap
      expect(brick(cur.weekStart)).toBe(true);
      expect(b / a).toBeGreaterThanOrEqual(1.05);
      expect(b / a).toBeLessThanOrEqual(1.15);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("the HYROX week keeps the same template, with the mini-taper applied to it", () => {
    const start = addDays(HYROX, -weekdayIndex(HYROX));
    const week = inWeek(p, start);
    const template = new Set(["0:push", "1:pull", "2:legs", "3:push", "4:pull", "5:bike", "6:run"]);
    const kinds = week.filter((s) => s.slot).map((s) => `${weekdayIndex(s.workout_date)}:${s.sport === "strength" ? s.title.replace("Strength: ", "").toLowerCase() : s.sport}`);
    for (const k of kinds) expect(template.has(k), k).toBe(true);
    expect(week.some((s) => s.title.startsWith("RACE DAY: HYROX"))).toBe(true);
    // The two days before the race are eased: no strength or hard work.
    const before = week.filter((s) => s.workout_date < HYROX && s.workout_date >= addDays(HYROX, -3));
    expect(before.every((s) => s.sport !== "strength" && !/long|tempo|intervals/i.test(s.title))).toBe(true);
    expect(week.some((s) => (s.purpose ?? "").includes("mini-taper before HYROX"))).toBe(false); // nothing is left in the easing window except the shakeout
  });

  it("shows the reason on every session", () => {
    const longRide = p.sessions.find((s) => s.title === "Bike: Long")!;
    expect(longRide.purpose).toMatch(/^Long ride — Z2, builds Ironman base$/);
  });
});

describe("blackouts and capacity", () => {
  it("never places a session in a blackout half-day", () => {
    const t = fixtureTemplate();
    t.blackout[1] = { am: true, pm: true }; // Tuesday is blocked all day: Pull has nowhere to go
    const p = generateSeason({ races, today: TODAY, prefs: sanitizeSeasonPrefs({ template: t }) });
    expect(p.sessions.some((s) => weekdayIndex(s.workout_date) === 1 && !!s.slot)).toBe(false);
    expect(p.notes.some((n) => n.note.kind === "unplaced")).toBe(true);
  });

  it("moves a session to the day's free half when one half is blacked out", () => {
    const t = fixtureTemplate();
    t.blackout[1].am = true;
    t.days[1] = { am: { kind: "pull" }, pm: null };
    const p = generateSeason({ races, today: TODAY, prefs: sanitizeSeasonPrefs({ template: t }) });
    const tue = p.sessions.filter((s) => weekdayIndex(s.workout_date) === 1 && s.title === "Strength: Pull");
    expect(tue.length).toBeGreaterThan(0);
    expect(tue.every((s) => s.slot === "pm")).toBe(true);
  });

  it("says so when a week wants more than the template holds", () => {
    const p = generateSeason({ races, today: TODAY, prefs: sanitizeSeasonPrefs({ template: fixtureTemplate(), maxHours: 20 }) });
    const cap = p.notes.find((n) => n.note.kind === "capacity" && (n.phase === "peak" || n.phase === "build"));
    expect(cap).toBeTruthy();
  });
});

describe("storm on the long-ride day (fixture)", () => {
  it("proposes a swap for that ride and leaves the plan untouched until confirmed", async () => {
    const { weatherProposals } = await import("./weather");
    const p = plan();
    const ride = p.sessions.find((s) => s.title === "Bike: Long" && s.workout_date > "2027-04-01")!;
    const sessions = p.sessions.map((s, i) => ({ id: `s${i}`, workout_date: s.workout_date, title: s.title, sport: s.sport, status: "planned", planned_duration_min: s.planned_duration_min }));
    const forecast = Array.from({ length: 7 }, (_, i) => ({ date: addDays(ride.workout_date, i - weekdayIndex(ride.workout_date)), code: 1, precipMm: 0, precipProb: 10, gustKmh: 15, tempMaxC: 18 })).map((d) =>
      d.date === ride.workout_date ? { ...d, code: 96, gustKmh: 70 } : d,
    );
    const before = JSON.stringify(sessions);
    const props = weatherProposals({ today: "2027-04-01", sessions, forecast });
    expect(props.some((x) => x.workoutId === sessions.find((s) => s.title === "Bike: Long" && s.workout_date === ride.workout_date)!.id)).toBe(true);
    expect(JSON.stringify(sessions)).toBe(before);
  });

  it("keeps the template when other preferences are saved", () => {
    const prefs = sanitizeSeasonPrefs({ template: fixtureTemplate(), pins: { strength: { name: "X", sessions: [{ title: "A" }] } }, library: { h_press: ["Barbell Bench Press"] }, weather: { lat: 47.61, lon: -122.33, label: "Seattle" } });
    const again = sanitizeSeasonPrefs(JSON.parse(JSON.stringify(prefs)));
    expect(again.template).toEqual(prefs.template);
    expect(again.pins.strength?.name).toBe("X");
    expect(again.library.h_press).toEqual(["Barbell Bench Press"]);
    expect(again.weather?.label).toBe("Seattle");
  });
});
