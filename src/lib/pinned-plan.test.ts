import { describe, expect, it } from "vitest";
import { formatPinned, parsePinned } from "./pinned-plan";
import { generateSeason, sanitizeSeasonPrefs } from "./season";
import { pplPreset } from "./week-template";

describe("pinned plans", () => {
  it("parses a strength plan typed as text", () => {
    const s = parsePinned("strength", "Upper A | 55\nBench press 4x8 @ 135\nRow 3x10\nPlank\n\nLower A\nSquat 5x5");
    expect(s).toHaveLength(2);
    expect(s[0]).toMatchObject({ title: "Upper A", minutes: 55 });
    expect(s[0].exercises).toEqual([{ name: "Bench press", sets: 4, reps: 8, weight_lb: 135 }, { name: "Row", sets: 3, reps: 10 }, { name: "Plank" }]);
    expect(formatPinned(s)).toContain("Bench press 4x8 @ 135");
  });

  it("follows the athlete's strength plan and scales it in deload and taper weeks, with the scaling reported", () => {
    const pins = { strength: { name: "My strength plan", sessions: parsePinned("strength", "Upper A\nBench press 4x8\nRow 4x8\n\nLower A\nSquat 4x6") } };
    const p = generateSeason({
      races: [{ id: "a", name: "Ironman France", date: "2027-09-05", type: "triathlon_140_6", priority: "A" }],
      today: "2026-12-08",
      prefs: sanitizeSeasonPrefs({ template: pplPreset(), pins }),
    });
    const strength = p.sessions.filter((s) => s.sport === "strength");
    expect(strength.every((s) => ["Upper A", "Lower A"].includes(s.title))).toBe(true);
    expect(strength.every((s) => s.purpose?.startsWith('From "My strength plan"'))).toBe(true);
    const deload = p.weeks.find((w) => w.note === "Deload week")!;
    const inDeload = strength.filter((s) => s.workout_date >= deload.weekStart && s.workout_date <= deload.weekEnd);
    expect(inDeload.length).toBeGreaterThan(0);
    expect(inDeload[0].structure?.exercises?.[0].sets).toBeLessThan(4);
    expect(inDeload[0].purpose).toContain("deload week");
    expect(p.notes.some((n) => n.note.kind === "scaled")).toBe(true);
  });
});
