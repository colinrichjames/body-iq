import { describe, expect, it } from "vitest";
import { bedtime, headerLine, rightNow, type RNInput, type RNSession } from "./right-now";

const s = (id: string, over: Partial<RNSession> = {}): RNSession => ({ id, title: id, sport: "bike", minutes: 90, start: null, status: "planned", completedAtMin: null, ...over });
const base: RNInput = { nowMin: 13 * 60 + 30 + 60, sessions: [], tomorrow: [], checkedInToday: false, logged: { breakfast: true, lunch: true, dinner: false }, planned: {}, fuel: {}, inProgress: null, race: null, carbLoad: null, workToday: null, prepTonight: [], wakeTomorrowMin: null, hasWorkPattern: true };
const h = (hh: number, mm = 0) => hh * 60 + mm;
const card = (over: Partial<RNInput>) => rightNow({ ...base, ...over });

describe("rightNow", () => {
  it("morning: day at a glance and the check-in", () => {
    const c = card({ nowMin: h(7), workToday: "WFH", sessions: [s("Long ride", { start: h(11) })] });
    expect(c.kind).toBe("morning");
    expect(c.lines).toContain("Work: WFH");
    expect(c.actions[0].label).toMatch(/Check in/);
  });
  it("morning after the check-in no longer asks for it", () => {
    expect(card({ nowMin: h(7), checkedInToday: true }).actions.map((a) => a.label)).not.toContain("Check in (30 seconds)");
  });
  it("within 90 min of a session: session, gear and the specific food", () => {
    const c = card({ nowMin: h(9, 45), sessions: [s("Long ride", { start: h(11) })], fuel: { "Long ride": { before: "2 × Banana" } } });
    expect(c.kind).toBe("pre");
    expect(c.lines[0]).toBe("Eat now: 2 × Banana");
    expect(c.lines[1]).toContain("Helmet");
  });
  it("pre card says so when the pantry has nothing", () => {
    expect(card({ nowMin: h(10, 30), sessions: [s("Ride", { start: h(11) })] }).lines[0]).toMatch(/Nothing in your pantry/);
  });
  it("a session further off does not trigger the pre card", () => {
    expect(card({ nowMin: h(8, 30), sessions: [s("Ride", { start: h(11) })] }).kind).toBe("morning");
  });
  it("during: an open session wins over everything", () => {
    const c = card({ nowMin: h(10), sessions: [s("Ride", { start: h(9), status: "in_progress" })], inProgress: { id: "Ride", title: "Ride" }, fuel: { Ride: { during: "1 gel every 30 min" } } });
    expect(c.kind).toBe("during");
    expect(c.lines[0]).toContain("1 gel");
  });
  it("post: recovery meal then how it felt, for two hours", () => {
    const sessions = [s("Ride", { start: h(7), status: "completed", completedAtMin: h(9) })];
    expect(card({ nowMin: h(9, 30), sessions, fuel: { Ride: { after: "Greek yogurt + bagel" } } }).lines[0]).toContain("Greek yogurt");
    expect(card({ nowMin: h(9, 30), sessions }).kind).toBe("post");
    expect(card({ nowMin: h(12, 0), sessions }).kind).not.toBe("post");
  });
  it("completed sessions stop being up next", () => {
    const c = card({ nowMin: h(15), sessions: [s("A", { status: "completed", completedAtMin: h(8) })] });
    expect(c.kind).toBe("done");
  });
  it("skips a skipped session", () => {
    expect(card({ nowMin: h(15), sessions: [s("A", { status: "skipped" })] }).kind).toBe("rest");
  });
  it("lunch and dinner: planned meal or what can I make", () => {
    expect(card({ nowMin: h(12, 15), logged: { breakfast: true, lunch: false, dinner: false }, planned: { lunch: "Chicken bowl" } }).lines[0]).toBe("Planned: Chicken bowl");
    const d = card({ nowMin: h(18), logged: { breakfast: true, lunch: true, dinner: false }, sessions: [s("A", { status: "completed", completedAtMin: h(7) })] });
    expect(d.kind).toBe("meal");
    expect(d.actions[0].label).toBe("What can I make?");
  });
  it("meal card gives way once the meal is logged", () => {
    expect(card({ nowMin: h(12, 15), logged: { breakfast: true, lunch: true, dinner: false }, sessions: [s("A", { start: h(17) })] }).kind).not.toBe("meal");
  });
  it("evening: tomorrow, prep and bedtime", () => {
    const c = card({ nowMin: h(21, 30), tomorrow: [s("Swim", { start: h(6) })], prepTonight: ["Chicken and rice"], wakeTomorrowMin: h(5) });
    expect(c.kind).toBe("evening");
    expect(c.lines.join("|")).toContain("Prep tonight: Chicken and rice");
    expect(c.lines.join("|")).toContain("9:00 PM");
  });
  it("rest day gets recovery focus", () => {
    const c = card({ nowMin: h(15) });
    expect(c.kind).toBe("rest");
    expect(c.title).toBe("Rest day");
  });
  it("race week is calm and shows the countdown", () => {
    const c = card({ nowMin: h(15), race: { name: "Ironman France", daysOut: 3 }, carbLoad: "Carb-load: 8 to 10 g/kg.", sessions: [s("Shakeout", { start: h(17) })] });
    expect(c.kind).toBe("race");
    expect(c.calm).toBe(true);
    expect(c.title).toBe("Ironman France in 3 days");
    expect(c.lines.join("|")).toContain("Carb-load");
  });
  it("a session still beats race week when it is about to start", () => {
    expect(card({ nowMin: h(16, 30), race: { name: "R", daysOut: 3 }, sessions: [s("Shakeout", { start: h(17) })] }).kind).toBe("pre");
  });
  it("asks for the one missing thing", () => {
    const c = card({ nowMin: h(15), hasWorkPattern: false, sessions: [s("Ride")] });
    expect(c.kind).toBe("missing");
    expect(c.actions[0].href).toBe("/day/work");
  });
  it("up next shows the time when there is one", () => {
    expect(card({ nowMin: h(15), sessions: [s("Run", { start: h(19) })] }).lines[0]).toBe("At 7:00 PM.");
  });
});

describe("bedtime and headerLine", () => {
  it("eight hours before waking", () => {
    expect(bedtime(h(5))).toBe("9:00 PM");
    expect(bedtime(null)).toBe("10:30 PM");
  });
  it("combines phase, week and the race", () => {
    expect(headerLine({ label: "Build 1 · Week 3 of 8" }, { name: "Alcatraz", daysOut: 54 })).toBe("Build 1 · Week 3 of 8 · Alcatraz in 54 days");
    expect(headerLine(null, null)).toBeNull();
    expect(headerLine(null, { name: "Alcatraz", daysOut: 1 })).toBe("Alcatraz in 1 day");
  });
});
