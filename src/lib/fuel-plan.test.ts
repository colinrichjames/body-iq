import { describe, expect, it } from "vitest";
import { bikeKitText, bikeCarbsPerHour, COLIN_FUEL, dayType, floorLb, fuelTargets, goalLbOn, leanLb, runCarbsPerHour, sanitizeFuel, weeklyCheckIn } from "./fuel-plan";

const monday = [{ sport: "strength", title: "Strength: Push", planned_duration_min: 45 }];
const saturday = [{ sport: "bike", title: "Bike: Long", planned_duration_min: 180 }];
const S = COLIN_FUEL;

describe("fuel targets", () => {
  it("classifies days", () => {
    expect(dayType([])).toBe("rest");
    expect(dayType(monday)).toBe("light");
    expect(dayType(saturday)).toBe("long");
    expect(dayType([{ sport: "bike", title: "Bike: Tempo", planned_duration_min: 60 }])).toBe("quality");
    expect(dayType([{ sport: "swim", title: "Swim: Technique", planned_duration_min: 45 }, { sport: "strength", title: "Strength: Pull", planned_duration_min: 30 }])).toBe("standard");
  });
  it("Monday (Light) and Saturday (Long) differ, protein is constant, fat at least 75", () => {
    const m = fuelTargets(S, "2027-01-04", monday);
    const s = fuelTargets(S, "2027-01-09", saturday);
    expect(m.type).toBe("light");
    expect(s.type).toBe("long");
    expect(s.carbs).toBeGreaterThan(m.carbs + 250);
    expect(s.protein).toBe(m.protein);
    expect(m.protein).toBe(200);
    expect(m.fat).toBeGreaterThanOrEqual(75);
    expect(s.fat).toBeGreaterThanOrEqual(75);
    expect(s.carbsPerKg).toBeGreaterThanOrEqual(8);
    expect(s.carbsPerKg).toBeLessThanOrEqual(10);
  });
  it("protein drops to 160-180 once fat loss is over", () => {
    expect(fuelTargets(S, "2027-07-10", saturday).protein).toBe(170);
  });
  it("a cut comes only out of Rest and Light days, carbs first", () => {
    const cut = { ...S, cutKcal: 200 };
    const lightBase = fuelTargets(S, "2027-01-04", monday);
    const lightCut = fuelTargets(cut, "2027-01-04", monday);
    expect(lightCut.carbs).toBe(lightBase.carbs - 50);
    expect(lightCut.protein).toBe(lightBase.protein);
    expect(fuelTargets(cut, "2027-01-09", saturday)).toEqual(fuelTargets(S, "2027-01-09", saturday));
    expect(fuelTargets(cut, "2027-01-06", [{ sport: "bike", title: "Bike: Tempo", planned_duration_min: 60 }])).toEqual(fuelTargets(S, "2027-01-06", [{ sport: "bike", title: "Bike: Tempo", planned_duration_min: 60 }]));
  });
  it("floor is 170 lb at 10% body fat and goalposts never sit under it", () => {
    expect(leanLb(S)).toBe(153);
    expect(floorLb(S)).toBeCloseTo(170, 0);
    const low = sanitizeFuel({ ...S, floorPct: 5, goalposts: [{ date: "2027-02-01", lb: 150 }] })!;
    expect(low.floorPct).toBe(10);
    expect(low.goalposts[0].lb).toBeGreaterThanOrEqual(floorLb(low));
  });
  it("goalposts interpolate", () => {
    expect(goalLbOn(S, "2027-02-28")).toBe(176);
    expect(goalLbOn(S, "2027-04-25")).toBe(173.5);
    expect(goalLbOn(S, "2027-01-31")).toBeLessThan(180);
    expect(goalLbOn(S, "2027-01-31")).toBeGreaterThan(176);
  });
  it("on-bike carbs progress 60 to 90 g/hr", () => {
    expect(bikeCarbsPerHour(S, "2027-01-09")).toBe(60);
    expect(bikeCarbsPerHour(S, "2027-06-05")).toBeGreaterThanOrEqual(75);
    expect(bikeCarbsPerHour(S, "2027-08-22")).toBe(90);
    expect(runCarbsPerHour(S, "2027-08-22")).toBeLessThanOrEqual(75);
  });
});

describe("fuel kit", () => {
  it("builds the bike pattern from waffles, gels and Nuun", () => {
    expect(bikeKitText(60)).toMatch(/1 waffle[\s\S]*2 gels[\s\S]*3 gels[\s\S]*Nuun/);
    expect(bikeKitText(90)).toMatch(/4 gels/);
  });
});

describe("weekly check-in", () => {
  const w = (lb: number) => Array.from({ length: 5 }, (_, i) => ({ day: `2027-02-0${i + 1}`, weight_lb: lb }));
  it("proposes one small cut in Base when above the goal", () => {
    const c = weeklyCheckIn({ s: S, today: "2027-02-07", phase: "base", weights: w(179), flags: [] });
    expect(c.kind).toBe("cut");
    if (c.kind === "cut") expect(c.kcal).toBe(150);
  });
  it("never cuts in Build, Peak, taper or race weeks", () => {
    for (const phase of ["build", "peak", "taper", "race"]) expect(weeklyCheckIn({ s: S, today: "2027-02-07", phase, weights: w(180), flags: [] }).kind).toBe("hold");
  });
  it("performance flags beat the scale and add fuel", () => {
    const c = weeklyCheckIn({ s: S, today: "2027-02-07", phase: "base", weights: w(180), flags: ["Two sessions rated too hard"] });
    expect(c.kind).toBe("add");
  });
  it("doesn't read creatine water as fat gain in the first weeks", () => {
    const withCreatine = { ...S, creatineStart: "2027-01-20" };
    expect(weeklyCheckIn({ s: withCreatine, today: "2027-02-07", phase: "base", weights: w(178.5), flags: [] }).kind).toBe("hold");
    expect(weeklyCheckIn({ s: { ...S, creatineStart: "2026-10-01" }, today: "2027-02-07", phase: "base", weights: w(178.5), flags: [] }).kind).toBe("cut");
  });
  it("Colin's setup has no creatine start date, so there is no scale slack", () => {
    expect(S.creatineStart).toBeNull();
    expect(weeklyCheckIn({ s: S, today: "2027-02-07", phase: "base", weights: w(178.5), flags: [] }).kind).toBe("cut");
  });
  it("never cuts toward the floor", () => {
    const c = weeklyCheckIn({ s: { ...S, goalposts: [{ date: "2027-01-01", lb: 175 }] }, today: "2027-02-07", phase: "base", weights: w(170.5), flags: [] });
    expect(c.kind).not.toBe("cut");
  });
});
