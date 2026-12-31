import { describe, expect, it } from "vitest";
import { NO_OPTIONS, buildCard, cardText, isCard, sanitizeOptions, type CardInput } from "./share-card";

const input: CardInput = {
  kind: "week",
  anchor: "2026-12-28",
  days: ["2026-12-28", "2026-12-29"],
  updated: "2026-12-30T00:00:00Z",
  sessions: { "2026-12-28": [{ title: "Long ride", sport: "bike", minutes: 180, start: "07:00", status: "planned", distanceKm: 80 }, { title: "Skipped swim", sport: "swim", minutes: 40, start: null, status: "skipped", distanceKm: null }], "2026-12-29": [] },
  work: { "2026-12-28": "WFH", "2026-12-29": "Office" },
  food: { "2026-12-28": { calories: 3200, protein: 160, carbs: 450, fat: 80, meals: [{ meal: "dinner", name: "Chicken and rice bowl" }] } },
  pantry: { "2026-12-28": ["2 × Banana before"] },
  grocery: ["Chicken breast", "Rice"],
  weightLb: 182.4,
  bodyFatPct: 14.2,
};

describe("buildCard", () => {
  it("shares training only by default", () => {
    const c = buildCard(input, NO_OPTIONS);
    const json = JSON.stringify(c);
    for (const secret of ["WFH", "Office", "Chicken", "Banana", "182", "14.2", "3200", "Rice"]) expect(json).not.toContain(secret);
    expect(c.days[0].sessions).toHaveLength(1);
    expect(c.days[0].sessions[0].title).toBe("Long ride");
  });
  it("includes each private piece only when its switch is on", () => {
    expect(buildCard(input, { ...NO_OPTIONS, work: true }).days[0].work).toBe("WFH");
    expect(buildCard(input, { ...NO_OPTIONS, food: true }).days[0].food?.meals[0].name).toBe("Chicken and rice bowl");
    expect(buildCard(input, { ...NO_OPTIONS, pantry: true }).days[0].pantry).toEqual(["2 × Banana before"]);
    expect(buildCard(input, { ...NO_OPTIONS, grocery: true }).grocery).toEqual(["Chicken breast", "Rice"]);
    expect(buildCard(input, { ...NO_OPTIONS, weight: true }).weight).toEqual({ lb: 182.4, bodyFatPct: null });
    expect(buildCard(input, { ...NO_OPTIONS, bodyFat: true }).weight).toEqual({ lb: null, bodyFatPct: 14.2 });
  });
  it("never carries a skipped session", () => {
    expect(JSON.stringify(buildCard(input, NO_OPTIONS))).not.toContain("Skipped");
  });
});

describe("cardText", () => {
  it("writes a readable week with times and no private lines by default", () => {
    const t = cardText(buildCard(input, NO_OPTIONS), "https://x.test/s/abc");
    expect(t).toContain("Week of");
    expect(t).toContain("7:00 AM Long ride, 180 min");
    expect(t).toContain("- Rest");
    expect(t).toContain("https://x.test/s/abc");
    expect(t).not.toContain("WFH");
  });
});

describe("sanitizeOptions and isCard", () => {
  it("only true means on", () => {
    expect(sanitizeOptions({ weight: "true", food: 1, work: true })).toEqual({ ...NO_OPTIONS, work: true });
    expect(sanitizeOptions(null)).toEqual(NO_OPTIONS);
  });
  it("rejects junk", () => {
    expect(isCard({ kind: "x" })).toBe(false);
    expect(isCard(buildCard(input, NO_OPTIONS))).toBe(true);
  });
});
