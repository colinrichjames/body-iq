import { describe, expect, it } from "vitest";
import { buildOptions, deficitAllowed, roleOf, sessionFuel, withoutDeficit, type FuelSession } from "./session-fuel";
import type { PantryItem } from "./pantry";
import type { Profile } from "./types";

const item = (name: string, m: { calories: number; protein_g: number; carbs_g: number; fat_g: number }, extra: Partial<PantryItem> = {}): PantryItem => ({ id: name, name, brand: null, location: "pantry", qty: 6, status: "in_stock", use_by: null, staple: false, section: "pantry", serving_label: "1 serving", barcode: null, ...m, ...extra });
const banana = item("Banana", { calories: 105, protein_g: 1, carbs_g: 27, fat_g: 0 });
const bagel = item("Bagel", { calories: 280, protein_g: 11, carbs_g: 55, fat_g: 1.5 });
const yogurt = item("Greek yogurt", { calories: 130, protein_g: 23, carbs_g: 8, fat_g: 0 });
const gel = item("Energy gel", { calories: 90, protein_g: 0, carbs_g: 23, fat_g: 0 });
const pantry = [banana, bagel, yogurt, gel];
const base = { pantry, setup: null, date: "2026-12-31", today: "2026-12-30", weightLb: 180 };
const s = (id: string, sport: string, minutes: number, start: number | null): FuelSession => ({ id, title: id, sport, minutes, start });

describe("roleOf", () => {
  it("sorts foods by what they do", () => {
    expect(roleOf({ calories: 105, protein_g: 1, carbs_g: 27, fat_g: 0 })).toBe("carb");
    expect(roleOf({ calories: 130, protein_g: 23, carbs_g: 8, fat_g: 0 })).toBe("protein");
    expect(roleOf({ calories: 280, protein_g: 11, carbs_g: 55, fat_g: 1.5 })).not.toBe("protein");
    expect(roleOf({ calories: 200, protein_g: 5, carbs_g: 5, fat_g: 18 })).toBeNull();
  });
});

describe("buildOptions", () => {
  it("gives exact items and servings", () => {
    const o = buildOptions({ goal: { carbs: 54, protein: 0 }, pantry, today: "2026-12-30", carbOnly: true });
    expect(o[0].picks[0].servings).toBeGreaterThan(0);
    expect(o[0].totals.carbs_g).toBeGreaterThanOrEqual(40);
    expect(o[0].missing).toEqual([]);
  });
  it("marks a pick short when the pantry has less than needed", () => {
    const o = buildOptions({ goal: { carbs: 80, protein: 0 }, pantry: [{ ...banana, qty: 1 }], today: "2026-12-30", carbOnly: true });
    expect(o[0].picks[0].short).toBe(true);
  });
  it("lists what is missing when the pantry has nothing that fits", () => {
    const o = buildOptions({ goal: { carbs: 60, protein: 30 }, pantry: [], today: "2026-12-30" });
    expect(o).toHaveLength(1);
    expect(o[0].picks).toEqual([]);
    expect(o[0].missing.length).toBe(2);
  });
  it("during-session food is portable only", () => {
    const o = buildOptions({ goal: { carbs: 120, protein: 0 }, pantry: [bagel, gel], today: "2026-12-30", portable: true, carbOnly: true });
    expect(o[0].picks.every((p) => p.name === "Energy gel")).toBe(true);
  });
  it("ignores items that are out", () => {
    const o = buildOptions({ goal: { carbs: 30, protein: 0 }, pantry: [{ ...banana, status: "out" }], today: "2026-12-30", carbOnly: true });
    expect(o[0].picks).toEqual([]);
  });
});

describe("sessionFuel", () => {
  it("a long ride gets before, during and after with times", () => {
    const r = sessionFuel({ ...base, sessions: [s("Long ride", "bike", 180, 7 * 60)] });
    expect(r.slots.map((x) => x.when)).toEqual(["before", "during", "after"]);
    expect(r.slots[0].timeText).toContain("5:30");
    expect(r.slots[1].goal.carbs).toBeGreaterThanOrEqual(150);
  });
  it("a short strength session gets after only, or a small before", () => {
    const r = sessionFuel({ ...base, sessions: [s("Lift", "strength", 50, 12 * 60)] });
    expect(r.slots.some((x) => x.when === "during")).toBe(false);
    expect(r.slots.some((x) => x.when === "after")).toBe(true);
  });
  it("two-a-day shares one between meal and does not double count", () => {
    const r = sessionFuel({ ...base, sessions: [s("Strength", "strength", 60, 6 * 60), s("Bike", "bike", 90, 9 * 60)] });
    const whens = r.slots.map((x) => x.when);
    expect(whens.filter((w) => w === "between")).toHaveLength(1);
    expect(r.slots.filter((x) => x.id === "Bike:before")).toHaveLength(0);
    expect(r.slots.filter((x) => x.id === "Strength:after")).toHaveLength(0);
  });
  it("sessions with no times still join when two", () => {
    const r = sessionFuel({ ...base, sessions: [s("A", "strength", 60, null), s("B", "bike", 90, null)] });
    expect(r.slots.some((x) => x.when === "between")).toBe(true);
  });
  it("far-apart sessions are fuelled separately", () => {
    const r = sessionFuel({ ...base, sessions: [s("A", "run", 60, 6 * 60), s("B", "bike", 90, 17 * 60)] });
    expect(r.slots.some((x) => x.when === "between")).toBe(false);
  });
  it("short sessions and mobility get nothing", () => {
    const r = sessionFuel({ ...base, sessions: [s("Mob", "mobility", 60, null), s("Walk", "run", 20, null)] });
    expect(r.slots).toEqual([]);
    expect(r.notes.length).toBe(1);
  });
  it("sums the first option of each slot", () => {
    const r = sessionFuel({ ...base, sessions: [s("Long ride", "bike", 180, 7 * 60)] });
    expect(r.around.carbs_g).toBe(Math.round(r.slots.reduce((n, x) => n + x.options[0].totals.carbs_g, 0)));
  });
});

describe("phase rule", () => {
  it("allows a deficit in base only", () => {
    expect(deficitAllowed("base")).toBe(true);
    for (const p of ["build", "peak", "taper", "race"]) expect(deficitAllowed(p)).toBe(false);
  });
  it("strips the cut from the fuel plan", () => {
    const p = { plan_prefs: { fuel: { cutKcal: 300, weightLb: 180 }, other: 1 } } as unknown as Profile;
    const q = withoutDeficit(p) as unknown as { plan_prefs: { fuel: { cutKcal: number }; other: number } };
    expect(q.plan_prefs.fuel.cutKcal).toBe(0);
    expect(q.plan_prefs.other).toBe(1);
    expect((p as unknown as { plan_prefs: { fuel: { cutKcal: number } } }).plan_prefs.fuel.cutKcal).toBe(300);
  });
});
