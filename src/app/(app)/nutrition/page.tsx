import { betaCoachOn } from "@/lib/beta";
import { loadNutritionDays } from "@/lib/nutrition-data";
import { QuickAddSubmit } from "@/components/quick-add-submit";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, isIsoDate } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { dayPlan, macroMismatch, targetsFor } from "@/lib/targets";
import { PlannedCalories } from "@/components/planned-calories";
import type { Profile, Workout } from "@/lib/types";
import { btnGhost, card, field } from "@/components/ui";
import { quickAdd, saveTargets } from "./actions";
import { DraftForm } from "@/components/draft-form";
import { SubmitButton } from "@/components/submit-button";
import { Field } from "@/components/field";
import { FuelToday, type DiaryItem } from "@/components/fuel-today";
import { FuelCheckInCard } from "./fuel-checkin";
import { fuelTargets, goalLbOn, sanitizeFuel, weeklyCheckIn } from "@/lib/fuel-plan";
import { blockPhaseOn, sanitizeSeasonPrefs } from "@/lib/season";
import { loggingStreak } from "@/lib/food-stats";
import { ChevronRight } from "lucide-react";
import { isUseSoon, restockSuggestions } from "@/lib/pantry";
import { loadGrocery, loadPantry } from "@/lib/pantry-data";

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ error?: string; d?: string }> }) {
  const { error, d } = await searchParams;
  const { supabase, userId } = await requireUser();
  const betaCoach = await betaCoachOn(supabase, userId);
  const today = await getToday();
  const since = addDays(today, -13);
  const day = d && isIsoDate(d) ? d : today;

  const [{ data: profile }, days, { data: wk }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
    loadNutritionDays(supabase, since),
    supabase.from("workouts").select("*").gte("workout_date", since).lte("workout_date", today).returns<Workout[]>(),
  ]);

  type Food = { id: string; day: string; meal: string; name: string; brand: string | null; amount_label: string | null; calories: number; protein_g: number; carbs_g: number; fat_g: number; sodium_mg: number | null; sugar_g: number | null; fiber_g: number | null };
  const [{ data: foodRows }, { data: dayWorkouts }, { data: finishedRows }] = await Promise.all([
    supabase.from("food_entries").select("id,day,meal,name,brand,amount_label,calories,protein_g,carbs_g,fat_g,sodium_mg,sugar_g,fiber_g").in("day", [day, addDays(day, -1)]).order("created_at").returns<Food[]>(),
    supabase.from("workouts").select("*").eq("workout_date", day).returns<Workout[]>(),
    supabase.from("day_finishes").select("day").gte("day", addDays(today, -400)).returns<{ day: string }[]>(),
  ]);
  const { data: manualRows } = await supabase.from("food_entries").select("day,calories").eq("source", "manual").gte("day", addDays(today, -90)).returns<{ day: string; calories: number }[]>();
  const quickAdds: Record<string, number> = {};
  for (const r of manualRows ?? []) quickAdds[r.day] = (quickAdds[r.day] ?? 0) + Number(r.calories);
  const todays = (foodRows ?? []).filter((f) => f.day === day);
  const meals: Record<string, DiaryItem[]> = {};
  for (const f of todays) (meals[f.meal] ??= []).push({ id: f.id, name: f.name, calories: Number(f.calories), entry: { id: f.id, meal: f.meal, name: f.name, brand: f.brand, amount_label: f.amount_label, calories: Number(f.calories), protein_g: Number(f.protein_g), carbs_g: Number(f.carbs_g), fat_g: Number(f.fat_g), sodium_mg: f.sodium_mg === null ? null : Number(f.sodium_mg), sugar_g: f.sugar_g === null ? null : Number(f.sugar_g), fiber_g: f.fiber_g === null ? null : Number(f.fiber_g) } });
  const yesterday: Record<string, string[]> = {};
  for (const f of (foodRows ?? []).filter((x) => x.day === addDays(day, -1))) (yesterday[f.meal] ??= []).push(f.name);
  const sum = (k: "calories" | "protein_g" | "carbs_g" | "fat_g") => todays.reduce((a, f) => a + Number(f[k]), 0);
  const finished = (finishedRows ?? []).map((r) => r.day);
  const workouts = wk ?? [];
  const rows = days ?? [];
  const week = rows.filter((d) => d.day >= addDays(today, -6) && (d.calories ?? 0) > 0);

  // Targets differ on training and rest days, so compare against the average of each logged day's own target.
  const avgTarget = (pick: (t: ReturnType<typeof targetsFor>) => number | null) => {
    const vals = week.map((d) => pick(targetsFor(d.day, workouts, profile ?? null))).filter((v): v is number => v !== null);
    return avg(vals);
  };
  const fuelSetup = sanitizeFuel((profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  let fuelToday: ReturnType<typeof fuelTargets> | null = null;
  let fuelCheck = weeklyCheckIn({ s: fuelSetup ?? ({ goalposts: [] } as never), today, phase: "base", weights: [], flags: [] });
  if (fuelSetup) {
    const prefs = sanitizeSeasonPrefs(profile?.plan_prefs);
    const { data: weighRows } = await supabase.from("weigh_ins").select("day,weight_lb").gte("day", addDays(today, -7)).returns<{ day: string; weight_lb: number }[]>();
    const hard = workouts.filter((x) => x.workout_date > addDays(today, -7) && x.effort === "hard").length;
    fuelToday = fuelTargets(fuelSetup, day, (dayWorkouts ?? []).filter((x) => x.status !== "skipped"));
    fuelCheck = weeklyCheckIn({ s: fuelSetup, today, phase: blockPhaseOn(prefs.blocks, today) ?? "base", weights: (weighRows ?? []).map((r) => ({ day: r.day, weight_lb: Number(r.weight_lb) })), flags: hard >= 2 ? [`${hard} sessions rated too hard this week`] : [] });
  }
  const stats = [
    { label: "Calories", unit: "", value: avg(week.map((d) => d.calories ?? 0)), target: avgTarget((t) => t.calories) },
    { label: "Protein", unit: " g", value: avg(week.map((d) => d.protein_g ?? 0)), target: avgTarget((t) => t.protein) },
    { label: "Carbs", unit: " g", value: avg(week.map((d) => d.carbs_g ?? 0)), target: avgTarget((t) => t.carbs) },
    { label: "Fat", unit: " g", value: avg(week.map((d) => d.fat_g ?? 0)), target: avgTarget((t) => t.fat) },
  ];

  const [pantryItems, groceryItems] = await Promise.all([loadPantry(supabase), loadGrocery(supabase)]);
  const soonCount = pantryItems.filter((p) => isUseSoon(p, today)).length;
  const restockCount = restockSuggestions(pantryItems).length;
  const listCount = groceryItems.filter((g) => !g.checked).length;
  const dayPlanToday = dayPlan(day, dayWorkouts ?? [], profile ?? null);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <FuelToday
        day={day}
        today={today}
        finished={finished}
        streak={loggingStreak(finished, today).current}
        targets={dayPlanToday.today}
        totals={{ calories: sum("calories"), protein: sum("protein_g"), carbs: sum("carbs_g"), fat: sum("fat_g") }}
        meals={meals}
        yesterday={yesterday}
        plannedSlot={<PlannedCalories plan={dayPlanToday} proteinLocked={!!profile?.protein_locked} allowOver={!!profile?.allow_over_plan} returnTo="/nutrition" />}
      />
      {fuelSetup && fuelToday && (
        <FuelCheckInCard setup={fuelSetup} today={fuelToday} targets={{ goal: goalLbOn(fuelSetup, today) }} check={fuelCheck} />
      )}
      <Link href="/nutrition/pantry" className={`${card} mt-4 flex items-center justify-between gap-3 active:opacity-80`}>
        <div className="min-w-0">
          <p className="text-[17px] font-semibold text-fuel">Pantry</p>
          <p className="text-sm text-zinc-400">
            {pantryItems.length === 0
              ? "Track what you have, see what you can make, build a grocery list."
              : `${pantryItems.length} item${pantryItems.length === 1 ? "" : "s"}${soonCount ? ` · ${soonCount} use soon` : ""}${restockCount ? ` · ${restockCount} to restock` : ""}${listCount ? ` · ${listCount} on your list` : ""}`}
          </p>
        </div>
        <ChevronRight size={20} strokeWidth={1.75} className="shrink-0 text-zinc-500" aria-hidden="true" />
      </Link>
      {error && <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      {betaCoach && (
        <Link href={`/coach?q=${encodeURIComponent("How am I doing on fuel today?")}`} className="mt-3 inline-block text-sm text-emerald-400">
          Ask coach about today&apos;s fuel
        </Link>
      )}

      {week.length > 0 && (
        <p className="mt-4 text-sm text-zinc-400">
          7-day average ({week.length} logged day{week.length === 1 ? "" : "s"}):{" "}
          {stats.map((s, i) => (
            <span key={s.label}>
              {i > 0 && " · "}
              <span className="font-medium text-zinc-100 tabular-nums">{s.value === null ? "--" : Math.round(s.value)}{s.unit}</span> {s.label.toLowerCase()}
              {s.target ? ` (of ${Math.round(s.target)})` : ""}
            </span>
          ))}
        </p>
      )}

      <details className={`${card} mt-4`}>
        <summary className="cursor-pointer font-medium">Quick add a day</summary>
      <DraftForm action={quickAdd} draftKey="nutrition-quick-add" className="mt-3 space-y-3">
        <p className="text-sm text-zinc-500">Type in a day&apos;s totals. They go into your food log as one &quot;Quick add&quot; line for that date (replacing an earlier quick add). Foods you logged that day stay.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" className="col-span-2"><input name="day" type="date" defaultValue={today} required className={field} /></Field>
          <Field label="Calories"><input name="calories" type="number" inputMode="numeric" required className={field} /></Field>
          <Field label="Protein (g)"><input name="protein_g" type="number" inputMode="decimal" className={field} /></Field>
          <Field label="Carbs (g)"><input name="carbs_g" type="number" inputMode="decimal" className={field} /></Field>
          <Field label="Fat (g)"><input name="fat_g" type="number" inputMode="decimal" className={field} /></Field>
        </div>
        <QuickAddSubmit existing={quickAdds} className={`${btnGhost} w-full`} />
      </DraftForm>
      </details>

      <details className={`${card} mt-4`}>
        <summary className="cursor-pointer font-medium">Daily targets</summary>
      <form action={saveTargets} className="mt-3 space-y-4">
        <p className="text-sm text-zinc-500">Calories come from Planned calories above (one number, edited there). Training days use the first macro set. Rest days use the second; leave it blank to use the training-day numbers.</p>
        <fieldset className="space-y-2">
          <legend className="text-sm text-zinc-300">Training day</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Protein (g)"><input name="protein_target_g" type="number" inputMode="numeric" defaultValue={profile?.protein_target_g ?? ""} className={field} /></Field>
            <Field label="Carbs (g)"><input name="carbs_target_g" type="number" inputMode="numeric" defaultValue={profile?.carbs_target_g ?? ""} className={field} /></Field>
            <Field label="Fat (g)"><input name="fat_target_g" type="number" inputMode="numeric" defaultValue={profile?.fat_target_g ?? ""} className={field} /></Field>
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm text-zinc-300">Rest day</legend>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rest-day calories (optional)"><input name="rest_calorie_target" type="number" inputMode="numeric" defaultValue={profile?.rest_calorie_target ?? ""} className={field} /></Field>
            <Field label="Protein (g)"><input name="rest_protein_g" type="number" inputMode="numeric" defaultValue={profile?.rest_protein_g ?? ""} className={field} /></Field>
            <Field label="Carbs (g)"><input name="rest_carbs_g" type="number" inputMode="numeric" defaultValue={profile?.rest_carbs_g ?? ""} className={field} /></Field>
            <Field label="Fat (g)"><input name="rest_fat_g" type="number" inputMode="numeric" defaultValue={profile?.rest_fat_g ?? ""} className={field} /></Field>
          </div>
        </fieldset>
        {[
          { label: "training day", t: { calories: profile?.calorie_target ?? null, protein: profile?.protein_target_g ?? null, carbs: profile?.carbs_target_g ?? null, fat: profile?.fat_target_g ?? null } },
          { label: "rest day", t: { calories: profile?.rest_calorie_target ?? null, protein: profile?.rest_protein_g ?? null, carbs: profile?.rest_carbs_g ?? null, fat: profile?.rest_fat_g ?? null } },
        ].map((x) => {
          const m = macroMismatch(x.t);
          return m ? (
            <p key={x.label} className="rounded-xl border border-amber-900 bg-amber-950/30 px-3 py-2 text-xs text-amber-300">
              {x.label[0].toUpperCase() + x.label.slice(1)}: {m} Adjust one so they agree.
            </p>
          ) : null;
        })}
        <SubmitButton className={`${btnGhost} w-full`}>Save targets</SubmitButton>
      </form>
      </details>
    </main>
  );
}
