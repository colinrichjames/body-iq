import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "./fake-supabase";
import { DEFAULT_SEASON_PREFS, generateSeason } from "@/lib/season";
import { loadNutritionDays } from "@/lib/nutrition-data";
import type { Reply } from "@/lib/coach-chat";

const TODAY = "2026-12-02"; // a Wednesday
const db = new FakeDb();

vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ supabase: db, userId: "user-1", email: null, isGuest: true }) }));
vi.mock("@/lib/today", () => ({ getToday: async () => TODAY, getTimeZone: async () => "America/Los_Angeles" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { askCoach } from "@/app/(app)/coach/actions";
import { confirmAction } from "@/app/(app)/coach/confirm";

function seed() {
  db.tables = {};
  const race = { id: "race-1", name: "Alcatraz Triathlon", race_type: "triathlon_olympic", race_date: "2027-03-14", priority: "A", location: null, goal: null, goal_time_sec: null };
  db.seed("races", [race]);
  const plan = generateSeason({ races: [{ id: race.id, name: race.name, date: race.race_date, type: "triathlon_olympic" as never, priority: "A" }], today: TODAY, prefs: DEFAULT_SEASON_PREFS });
  db.seed("season_plans", [{ status: "active", timeline: { sig: "x", weeks: plan.weeks } }]);
  db.seed(
    "workouts",
    plan.sessions.map((s) => ({ ...s, status: "planned", generated: true, description: s.description ?? "" })),
  );
  db.seed("profiles", [{ id: "user-1", protein_target_g: 160, calorie_target: 2400, carbs_target_g: 280, fat_target_g: 70 }]);
}

const transcript: string[] = [];
const show = (who: string, r: Reply | string) => {
  if (typeof r === "string") return transcript.push(`${who}: ${r}`);
  const cards = (r.actions ?? []).map((c) => `   [card] ${c.title}\n${c.lines.map((l) => `      - ${l}`).join("\n")}${c.fields ? `\n      fields: ${c.fields.map((f) => `${f.label}=${f.value}`).join("; ")}` : ""}`);
  transcript.push([`${who}: ${r.text}`, ...(r.lines ?? []).map((l) => `   ${l}`), ...cards].join("\n"));
};

describe("Swole Mate conversation flow", () => {
  beforeEach(seed);

  it("runs the six scripts", async () => {
    // Mirrors the chat client: it keeps the latest focus and sends it back with the next question.
    let focus: Reply["focus"];
    const ask = async (q: string) => {
      transcript.push(`\nYOU: ${q}`);
      const r = await askCoach(q, { focus });
      if (r.focus) focus = { ...focus, ...r.focus };
      show("SWOLE MATE", r);
      return r;
    };
    const confirm = async (id: string, values?: Record<string, string | number | boolean>) => {
      const r = await confirmAction(id, values);
      if (r.workoutId) focus = { ...focus, workoutId: r.workoutId };
      transcript.push(`YOU: [Confirm]\nSWOLE MATE: ${r.message}`);
      return r;
    };

    // 1 + 2
    const r1 = await ask("What's today's workout?");
    expect(r1.text).toMatch(/session|Nothing is planned/);
    const r2 = await ask("What does my training plan look like?");
    expect(r2.lines?.join(" ")).toMatch(/phase, week \d+ of \d+ toward Alcatraz Triathlon/);
    expect(r2.lines?.join(" ")).toMatch(/days? away/);
    expect(r2.suggestions?.[0]).toMatch(/next 7 days/);

    // 3: meal
    const before = await ask("How much protein do I have left?");
    expect(before.text).toBe("160 g protein left today.");
    const r3 = await ask("Add a meal to today: two eggs and oatmeal");
    const card = r3.actions![0];
    expect(card.title).toMatch(/Log to breakfast|Log to lunch|Log to dinner|Log to snack/);
    expect(db.rows("food_entries")).toHaveLength(0); // nothing before confirm
    const ok = await confirm(card.id);
    expect(ok.ok).toBe(true);
    const logged = db.rows("food_entries");
    expect(logged.map((r) => r.name)).toEqual(expect.arrayContaining(["Egg"]));
    expect(logged.find((r) => r.name === "Egg")!.calories).toBe(144);
    const days = await loadNutritionDays(db as never, TODAY);
    const eaten = days.find((d) => d.day === TODAY)!;
    expect(eaten.calories).toBe(294);
    expect(db.rows("nutrition_days").find((d) => d.day === TODAY)!.protein_g).toBe(eaten.protein_g);

    // 5: protein left accounts for it
    const r5 = await ask("How much protein do I have left?");
    expect(r5.text).toBe(`${Math.round(160 - eaten.protein_g!)} g protein left today.`);
    transcript.push(`   (check: Fuel/dashboard total now ${eaten.calories} cal, ${eaten.protein_g} g protein)`);

    // 4: workout
    const r4 = await ask("Add a workout: squats 4×5 at 60 kg, then rows");
    expect(db.rows("workouts").some((w) => w.title === "Strength session")).toBe(false);
    await confirm(r4.actions![0].id);
    const w = db.rows("workouts").find((x) => x.title === "Strength session")!;
    const ex = (w.structure as { exercises: { name: string; sets: number; reps: number; weight_lb?: number }[] }).exercises;
    expect(ex[0]).toMatchObject({ name: "Back Squat", sets: 4, reps: 5, weight_lb: 132.3 });
    expect(ex[1]).toMatchObject({ name: "Barbell Row", sets: 3, reps: 8 });
    transcript.push(`   (check: workout saved ${w.workout_date}: ${ex.map((e) => `${e.name} ${e.sets}x${e.reps}${e.weight_lb ? ` @ ${e.weight_lb} lb` : ""}`).join(", ")})`);

    // 6: follow-up resolves to the session just discussed
    const r6 = await ask("Move it to Friday");
    expect(r6.actions![0].title).toBe("Move Strength session to Fri, Dec 4");
    expect(r6.actions![0].lines.join(" ")).toContain("Wed, Dec 2 to Fri, Dec 4");
    await confirm(r6.actions![0].id);
    expect(db.rows("workouts").find((x) => x.id === w.id)!.workout_date).toBe("2026-12-04");

    if (process.env.PRINT_TRANSCRIPT) console.log(transcript.join("\n"));
  });

  it("covers the wider conversation", async () => {
    const out: string[] = [];
    let focus: Reply["focus"];
    const ask = async (q: string) => {
      const r = await askCoach(q, { focus });
      if (r.focus) focus = { ...focus, ...r.focus };
      show("SWOLE MATE", r);
      out.push(`\nYOU: ${q}\n${transcript.pop()}`);
      return r;
    };
    // follow-up on the day
    await ask("What's today's workout?");
    const tom = await ask("What about tomorrow?");
    expect(tom.text).toMatch(/tomorrow|Nothing is planned/);
    // mixed question + action
    const mixed = await ask("What's today's workout? Actually move it to Friday.");
    expect(mixed.actions?.[0].title).toMatch(/^Move .* to Fri, Dec 4$/);
    expect(mixed.text).toMatch(/session/);
    // bump target with before -> after
    const bump = await ask("Bump my protein target to 180");
    expect(bump.actions![0].lines.join(" ")).toContain("160 g \u2192 180 g");
    await confirmAction(bump.actions![0].id);
    expect(db.rows("profiles")[0].protein_target_g).toBe(180);
    // sport swap
    const swap = await ask("Swap today's bike for a run");
    expect(swap.actions![0].title).toMatch(/^Swap .* for a run$/);
    // weakest-link reads with thin data say so
    const stalled = await ask("Why has my bench stalled?");
    expect(stalled.text).toMatch(/can't|don't have/);
    const ready = await ask("Am I ready for Alcatraz?");
    expect(ready.text).toMatch(/can't call it yet/);
    const lr = await ask("Is my long run long enough?");
    expect(lr.text).toMatch(/can't judge/);
    // protein after a meal, follow-up to dinner
    const meal = await ask("Log my lunch: chicken bowl and a shake");
    expect(meal.actions![0].lines.join(" ")).toContain("rough estimate");
    const again = await ask("Add that to dinner too");
    expect(again.actions![0].title).toMatch(/^Log to dinner/);
    // pain switches to plain voice and offers a skip
    const pain = await ask("My knee hurts, I can't run today");
    expect(pain.text).toMatch(/can't diagnose/);
    expect(pain.actions?.[0].title).toMatch(/Skip/);
    const after = await ask("What should I eat after my long run?");
    expect(after.text).toMatch(/eat after it/);
    if (process.env.PRINT_TRANSCRIPT) console.log(out.join("\n"));
  });
});
