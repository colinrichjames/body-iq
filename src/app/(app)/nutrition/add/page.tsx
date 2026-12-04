import { requireUser } from "@/lib/auth";
import { addDays, isIsoDate } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { isDiaryMeal } from "@/lib/diary";
import { frequentFoods, recentFoods, type SavedFood } from "@/lib/meals";
import { FoodAdder } from "../log/food-adder";

/** Pick a meal on the Fuel tab, land here: search, history, saved meals, recipes and foods, one tap to add. */
export default async function AddFoodPage({ searchParams }: { searchParams: Promise<{ d?: string; meal?: string }> }) {
  const { d, meal } = await searchParams;
  const { supabase } = await requireUser();
  const today = await getToday();
  const day = d && isIsoDate(d) ? d : today;

  const [{ data: recentRows }, { data: savedRows }, { data: customRows }] = await Promise.all([
    supabase.from("food_entries").select("name,brand,amount_label,calories,protein_g,carbs_g,fat_g,sodium_mg,sugar_g,fiber_g,created_at").neq("meal", "other").gte("day", addDays(today, -45)).order("created_at", { ascending: false }).limit(400),
    supabase.from("saved_foods").select("id,kind,name,portions,items").order("created_at", { ascending: false }).returns<SavedFood[]>(),
    supabase.from("custom_foods").select("name,brand,serving_label,calories,protein_g,carbs_g,fat_g").order("created_at", { ascending: false }).limit(100),
  ]);
  const customFoods = (customRows ?? []).map((c) => ({
    name: c.name as string,
    brand: (c.brand as string | null) ?? null,
    amount_label: c.serving_label as string,
    calories: Number(c.calories),
    protein_g: Number(c.protein_g),
    carbs_g: Number(c.carbs_g),
    fat_g: Number(c.fat_g),
    sodium_mg: null,
    sugar_g: null,
    fiber_g: null,
  }));
  const rows = (recentRows ?? []) as unknown as Parameters<typeof recentFoods>[0];
  const saved = savedRows ?? [];

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <FoodAdder
        day={day}
        initialMeal={isDiaryMeal(meal) ? meal : undefined}
        backHref={day === today ? "/nutrition" : `/nutrition?d=${day}`}
        recents={recentFoods(rows, 15)}
        frequent={frequentFoods(rows, 15)}
        favourites={saved.filter((x) => x.kind === "favorite")}
        meals={saved.filter((x) => x.kind !== "favorite")}
        customFoods={customFoods}
      />
    </main>
  );
}
