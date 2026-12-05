import { describe, expect, it } from "vitest";
import { applyEdits, buildMeal, buildWorkout, resolvePart } from "./coach-build";
import { parseMealRequest, parseWorkoutRequest } from "./coach-nl";

const none = { saved: [], recent: [], off: [] };
const today = "2026-12-04";

describe("buildMeal", () => {
  const req = parseMealRequest("Add a meal to today: two eggs and oatmeal", {
    today,
  })!;
  const rs = req.parts.map((p) => resolvePart(p, none));
  it("resolves from the app's food list, never invented", () => {
    expect(rs[0]!.base.name).toBe("Egg");
    expect(rs[0]!.servings).toBe(2);
    expect(rs[1]!.base.name).toMatch(/oats/i);
  });
  it("builds a card with totals, a guessed meal and editable fields", () => {
    const b = buildMeal(req, rs, 8, today);
    if (!("proposal" in b)) throw new Error("ask");
    const items = b.proposal.params.items as {
      calories: number;
      protein_g: number;
    }[];
    expect(items[0].calories).toBe(144);
    expect(b.proposal.params.meal).toBe("breakfast");
    expect(b.proposal.lines.join(" ")).toContain("guessed from the time of day");
    expect(b.proposal.fields.map((f) => f.key)).toEqual(["meal", "servings_0", "servings_1"]);
  });
  it("asks one question for an unknown food", () => {
    const r = parseMealRequest("log my lunch: zorblax", { today })!;
    expect("ask" in buildMeal(r, [null], 12, today)).toBe(true);
  });
  it("labels dish estimates", () => {
    const r = parseMealRequest("Log my lunch: chicken bowl and a shake", {
      today,
    })!;
    const b = buildMeal(
      r,
      r.parts.map((p) => resolvePart(p, none)),
      12,
      today,
    );
    if (!("proposal" in b)) throw new Error("ask");
    expect(b.proposal.lines.join(" ")).toContain("rough estimate");
  });
  it("applies edits and recomputes", () => {
    const b = buildMeal(req, rs, 8, today);
    if (!("proposal" in b)) throw new Error("ask");
    const e = applyEdits("log_food", b.proposal.params, {
      meal: "dinner",
      servings_0: 3,
    });
    if ("error" in e) throw new Error(e.error);
    expect(e.params.meal).toBe("dinner");
    expect((e.params.items as { calories: number }[])[0].calories).toBe(216);
    expect("error" in applyEdits("log_food", b.proposal.params, { servings_0: 0 })).toBe(true);
  });
});

describe("buildWorkout", () => {
  it("keeps loads and defaults missing ones from history", () => {
    const req = parseWorkoutRequest("Add a workout: squats 4x5 at 60 kg, then rows", { today });
    if (!req || "ask" in req) throw new Error("no");
    const b = buildWorkout(req, [{ name: "Barbell Row", weightLb: 110, sets: 3, reps: 8 }]);
    if (!("proposal" in b)) throw new Error("ask");
    const l = b.proposal.params.lifts as {
      name: string;
      sets: number;
      reps: number;
      weight_lb: number | null;
    }[];
    expect(l[0]).toMatchObject({
      name: "Back Squat",
      sets: 4,
      reps: 5,
      weight_lb: 132.3,
    });
    expect(l[1]).toMatchObject({ name: "Barbell Row", weight_lb: 110 });
    expect(b.proposal.lines.join(" ")).toContain("last session's 110 lb");
  });
  it("validates edits", () => {
    const req = parseWorkoutRequest("add a workout: squats 4x5 at 60 kg", {
      today,
    });
    if (!req || "ask" in req) throw new Error("no");
    const b = buildWorkout(req, []);
    if (!("proposal" in b)) throw new Error("ask");
    expect("error" in applyEdits("add_workout", b.proposal.params, { sets_0: 0 })).toBe(true);
    const ok = applyEdits("add_workout", b.proposal.params, { weight_0: 140 });
    if ("error" in ok) throw new Error(ok.error);
    expect((ok.params.lifts as { weight_lb: number }[])[0].weight_lb).toBe(140);
  });
});
