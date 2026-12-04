"use client";

import { findCommon, type CommonFood } from "@/lib/common-foods";
import { builtinFood, CATEGORIES, CATEGORY_KEYS, findInCategory, type CategoryKey } from "@/lib/food-categories";
import { useToast } from "@/components/toast";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { btnGhost, btnPrimary, field } from "@/components/ui";
import { isBarcode, isChecked, itemToFood, rankFoods, scaleFood, type Food } from "@/lib/food";
import { addFoodEntries, addFoodEntry, copyDay, copyMeal, deleteSavedFood, logSavedFood, updateSavedFood } from "./actions";
import { Spinner } from "@/components/submit-button";
import { RecipeBuilder, ingredientFromItem, type Ingredient } from "./recipe-builder";
import { sumItems } from "@/lib/meals";
import { FoodOverview } from "./food-overview";
import { matchItems, perPortion, type MealItem, type SavedFood } from "@/lib/meals";
import { addDays } from "@/lib/dates";
import { Scanner } from "./scanner";
import { SwipeRow } from "@/components/swipe-row";
import { Field } from "@/components/field";
import { CheckedBadge, FoodInfo } from "./food-info";

type Tab = "history" | "meals" | "recipes" | "foods";
const TABS: { key: Tab; label: string }[] = [
  { key: "history", label: "History" },
  { key: "meals", label: "My Meals" },
  { key: "recipes", label: "My Recipes" },
  { key: "foods", label: "My Foods" },
];
const itemKey = (i: { name: string; brand: string | null }) => `${i.name.toLowerCase()}|${(i.brand ?? "").toLowerCase()}`;
const foodToItem = (f: Food): MealItem => ({ name: f.name, brand: f.brand, amount_label: `1 × ${f.servingLabel}`, calories: f.calories, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, sodium_mg: f.sodium_mg, sugar_g: f.sugar_g, fiber_g: f.fiber_g });

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
const MEAL_LABEL: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };

function defaultMeal(): (typeof MEALS)[number] {
  const h = new Date().getHours();
  return h < 10 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack";
}

/**
 * The "add food" screen for one meal, laid out like a food diary: a back arrow and the meal name, a search bar, then
 * History / My Meals / My Recipes / My Foods tabs. Every row has a + that logs it straight away.
 */
export function FoodAdder({ day, initialMeal, backHref = "/nutrition", recents, frequent, favourites, meals: serverMeals, customFoods = [] }: { day: string; initialMeal?: (typeof MEALS)[number]; backHref?: string; recents: MealItem[]; frequent: { item: MealItem; count: number }[]; favourites: SavedFood[]; meals: SavedFood[]; /** Foods typed in by hand with Save this food ticked. */ customFoods?: MealItem[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [meal, setMeal] = useState<(typeof MEALS)[number]>(() => initialMeal ?? defaultMeal());
  const pickMeal = (m: (typeof MEALS)[number]) => setMeal(m);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [picked, setPicked] = useState<Food | null>(null);
  const [servings, setServings] = useState("1");
  const [manual, setManual] = useState<{ barcode: string | null; name?: string; prefill?: CommonFood } | null>(null);
  const [emptyFor, setEmptyFor] = useState<string | null>(null);
  /** The last term a search finished for; while it differs from what is typed, a search is waiting or running. */
  const [searchedFor, setSearchedFor] = useState("");
  const latest = useRef(0);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>("history");
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [builder, setBuilder] = useState<null | "meal" | "recipe">(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingSaved, setEditingSaved] = useState(false);
  // What was just saved shows in the lists at once; the server's copy replaces it as soon as the page refreshes.
  const [justSaved, setJustSaved] = useState<{ base: SavedFood[]; items: SavedFood[] }>({ base: serverMeals, items: [] });
  const pending = justSaved.base === serverMeals ? justSaved.items : [];
  const meals = [...serverMeals.map((m) => pending.find((p) => p.id === m.id) ?? m), ...pending.filter((p) => !serverMeals.some((m) => m.id === p.id || (m.kind === p.kind && m.name.toLowerCase() === p.name.toLowerCase())))];
  const onSaved = (item: SavedFood) => setJustSaved((j) => ({ base: serverMeals, items: [...(j.base === serverMeals ? j.items.filter((x) => x.id !== item.id) : []), item] }));
  const [incoming, setIncoming] = useState<{ ingredient: Ingredient; n: number } | null>(null);
  const [portions, setPortions] = useState<Record<string, string>>({});
  const [copyFrom, setCopyFrom] = useState(() => addDays(day, -1));
  const [copyWhat, setCopyWhat] = useState<string>("day");
  const searching = q.trim().length >= 2;
  const mine = matchItems([...recents, ...frequent.map((f) => f.item), ...favourites.map((f) => ({ ...f.items[0], name: f.name }))], q, 5);

  async function logSaved(s: SavedFood, eaten?: number) {
    const p = eaten ?? Number(portions[s.id] ?? "1");
    setSaving(true);
    const res = await logSavedFood(s.id, day, meal, p);
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(`Added ${s.name} to ${meal}.`);
    setNote(null);
    router.refresh();
  }

  /** Takes one food out of a saved meal or recipe. A meal always keeps at least one food; to remove them all, delete the meal. */
  async function removeFoodFrom(s: SavedFood, index: number) {
    if (s.items.length <= 1) return toast("A meal needs at least one food. Delete the meal instead.", "error");
    const gone = s.items[index];
    const res = await updateSavedFood(s.id, { name: s.name, portions: s.portions, items: s.items.filter((_, i) => i !== index) });
    if (res.error) return toast(res.error, "error");
    toast(`Removed ${gone.name} from ${s.name}.`);
    router.refresh();
  }

  async function removeSaved(s: SavedFood): Promise<boolean> {
    if (!window.confirm(`Delete ${s.name} from your saved foods?`)) return false;
    const res = await deleteSavedFood(s.id);
    if (res.error) {
      setNote(res.error);
      return false;
    }
    toast(`Deleted ${s.name}.`);
    router.refresh();
    return true;
  }

  async function copyPrevious() {
    setSaving(true);
    const res = await copyMeal(addDays(day, -1), meal, day, meal);
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(res.added ? `Copied yesterday's ${meal}.` : `Nothing logged for ${meal} yesterday.`);
    setNote(null);
    router.refresh();
  }

  async function copyYesterday() {
    setSaving(true);
    const res = await copyDay(addDays(day, -1), day);
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(res.added ? `Copied yesterday: ${res.added} food${res.added === 1 ? "" : "s"}.` : "Nothing was logged yesterday.");
    setNote(null);
    router.refresh();
  }

  async function copy() {
    setSaving(true);
    const res = copyWhat === "day" ? await copyDay(copyFrom, day) : await copyMeal(copyFrom, copyWhat, day, meal);
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(`Copied ${res.added} food${res.added === 1 ? "" : "s"}.`);
    setNote(null);
    router.refresh();
  }

  async function lookup(code: string) {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/food/barcode?code=${encodeURIComponent(code)}`);
      const j = (await res.json()) as { food?: Food | null; notFound?: boolean; error?: string };
      if (j.food) {
        setPicked(j.food);
        setServings("1");
      } else if (j.notFound) {
        setNote(`Barcode ${code} isn't in Open Food Facts. Enter it once and it's saved for next time.`);
        setManual({ barcode: code });
      } else setNote(j.error ?? "Lookup failed.");
    } catch {
      setNote("No connection. Try again.");
    }
    setBusy(false);
  }

  const onScan = useCallback((code: string) => {
    setScanning(false);
    void lookup(code);
  }, []);

  /** Runs one search. Only the newest call may touch the screen, so a slow earlier answer never overwrites a later one. */
  async function search(explicit = true) {
    const term = q.trim();
    if (isBarcode(term)) return explicit ? lookup(term) : undefined;
    if (term.length < 2) return;
    const mine = ++latest.current;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/food/search?q=${encodeURIComponent(term)}`);
      const j = (await res.json()) as { foods?: Food[]; warning?: string | null };
      if (mine !== latest.current) return;
      setResults(j.foods ?? []);
      setNote(j.warning ?? null);
      setEmptyFor(!(j.foods ?? []).length && !j.warning ? term : null);
    } catch {
      if (mine !== latest.current) return;
      setNote("No connection. Try again.");
    }
    if (mine === latest.current) {
      setBusy(false);
      setSearchedFor(term);
    }
  }

  function onType(value: string) {
    setQ(value);
    if (value.trim().length < 2) {
      latest.current++; // drop any search still in flight
      setBusy(false);
      setSearchedFor("");
      setResults([]);
      setEmptyFor(null);
      setNote(null);
    }
  }

  // Live search: wait for a short pause in typing, then search. Enter and the Search button still work straight away.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || isBarcode(term)) return;
    const t = setTimeout(() => void search(false), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  /** Sends a food to the meal being built. */
  function toBuilder(ingredient: Ingredient) {
    setIncoming((cur) => ({ ingredient, n: (cur?.n ?? 0) + 1 }));
    setQ("");
    setResults([]);
    setEmptyFor(null);
    setNote(null);
  }
  const addFood = (f: Food) => (building ? toBuilder({ food: f, servings: "1" }) : void reAdd(foodToItem(f)));
  const addItem = (m: MealItem) => (building ? toBuilder(ingredientFromItem(m)) : void reAdd(m));

  async function submitPicked() {
    if (!picked) return;
    const s = Number(servings);
    if (!Number.isFinite(s) || s <= 0 || s > 50) return setNote("Enter how many servings.");
    if (building) {
      toBuilder({ food: picked, servings: String(s) });
      setPicked(null);
      return;
    }
    setSaving(true);
    const t = scaleFood(picked, s);
    const res = await addFoodEntry({
      day,
      meal,
      name: picked.name,
      brand: picked.brand,
      barcode: picked.barcode,
      amountLabel: `${s} × ${picked.servingLabel}`,
      ...t,
    });
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(`Added ${picked.name}.`);
    setPicked(null);
    setResults([]);
    setQ("");
    router.refresh();
  }

  async function reAdd(r: MealItem) {
    const res = await addFoodEntries(day, meal, [{ ...r, amount_label: r.amount_label && r.amount_label !== "again" ? r.amount_label : null }]);
    if (res.error) setNote(res.error);
    else {
      toast(`Added ${r.name}.`);
      router.refresh();
    }
  }

  // Called from a submit handler, not a form action: router.refresh() inside a form action's transition waits until the action
  // ends, which left the totals stale until a reload.
  async function submitManual(form: FormData) {
    const num = (k: string) => Number(String(form.get(k) ?? "").trim() || 0);
    const sv = Math.max(0.1, Number(String(form.get("servings") ?? "1")) || 1);
    const per = { calories: num("calories"), protein_g: num("protein_g"), carbs_g: num("carbs_g"), fat_g: num("fat_g") };
    if (building) {
      const nm = String(form.get("name") ?? "").trim();
      if (!nm) return setNote("Give the food a name.");
      toBuilder({ food: { source: "custom", barcode: manual?.barcode ?? null, name: nm, brand: String(form.get("brand") ?? "").trim() || null, servingLabel: String(form.get("serving_label") ?? "").trim() || "1 serving", ...per, sodium_mg: null, sugar_g: null, fiber_g: null }, servings: String(sv) });
      setManual(null);
      return;
    }
    setSaving(true);
    const res = await addFoodEntry({
      day,
      meal,
      name: String(form.get("name") ?? ""),
      brand: String(form.get("brand") ?? "") || null,
      barcode: manual?.barcode ?? null,
      amountLabel: `${sv} × ${String(form.get("serving_label") ?? "serving") || "serving"}`,
      calories: per.calories * sv,
      protein_g: per.protein_g * sv,
      carbs_g: per.carbs_g * sv,
      fat_g: per.fat_g * sv,
      saveCustom: form.get("remember") ? { servingLabel: String(form.get("serving_label") ?? "") || "1 serving", perServing: per } : null,
    });
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(`Added ${String(form.get("name") ?? "food")}.`);
    setManual(null);
    setNote(null);
    router.refresh();
  }


  const rankedAll = rankFoods(results, q);
  const localMatches = category && searching ? findInCategory(category, q).map(builtinFood) : [];
  const ranked = category
    ? [...localMatches, ...rankedAll.filter((f) => f.category === category && !localMatches.some((l) => l.name.toLowerCase() === f.name.toLowerCase()))]
    : rankedAll;
  const recipes = meals.filter((m) => m.kind === "recipe");
  const savedMeals = meals.filter((m) => m.kind === "meal");
  const home = !picked && !manual;
  /** True while a meal or recipe is being made or edited: the search bar at the top then adds to it instead of logging. */
  const building = builder !== null || editingSaved;
  /** A new meal or recipe has no name yet: only its name box shows, then the search bar appears. */
  const [nameSet, setNameSet] = useState(false);
  const awaitingName = builder !== null && !nameSet;
  const open = meals.find((m) => m.id === openId) ?? null;
  const term = q.trim();
  const loading = term.length >= 2 && !isBarcode(term) && (busy || searchedFor !== term);
  const showTabs = home && !searching && !open && !category && !building;

  return (
    <section id="add" className="scroll-mt-4">
      <div className="flex items-center gap-3">
        <Link href={backHref} aria-label="Back to diary" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-xl text-zinc-200 active:bg-zinc-800">
          &larr;
        </Link>
        <label className="relative mx-auto flex items-center gap-1 text-xl font-semibold text-emerald-400">
          <span className="sr-only">Meal</span>
          <select value={meal} onChange={(e) => pickMeal(e.target.value as (typeof MEALS)[number])} className="appearance-none bg-transparent pr-5 text-center text-xl font-semibold text-emerald-400 outline-none" aria-label="Meal">
            {MEALS.map((m) => (
              <option key={m} value={m} className="bg-zinc-900 text-base text-zinc-100">
                {MEAL_LABEL[m]}
              </option>
            ))}
          </select>
          <span aria-hidden className="pointer-events-none absolute right-0 text-sm">&#9662;</span>
        </label>
        <span aria-hidden className="w-11 shrink-0" />
      </div>

      {home && !awaitingName && (
        <div className="mt-4 flex gap-2">
          <div className="relative min-w-0 flex-1">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              value={q}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void search())}
              aria-label="Search a food or type a barcode"
              placeholder="Search foods, brands, barcodes"
              className={`${field} rounded-full !pl-11`}
            />
          </div>
          {searching && (
            <button type="button" onClick={() => void search()} disabled={busy} className={`${btnGhost} shrink-0 rounded-full`}>
              {busy ? "..." : "Search"}
            </button>
          )}
        </div>
      )}
      {home && !awaitingName && scanning && <Scanner onCode={onScan} onClose={() => setScanning(false)} />}

      {home && !awaitingName && (
        <div className="mt-3 flex gap-2">
          {CATEGORY_KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory((cur) => (cur === k ? null : k))} className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${category === k ? "border-emerald-500 bg-emerald-500/20 text-emerald-300" : "border-zinc-700 text-zinc-300"}`}>
              {CATEGORIES[k].label}
            </button>
          ))}
        </div>
      )}

      {home && !awaitingName && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setScanning((v) => !v)} aria-pressed={scanning} className={`flex flex-col items-center gap-1.5 rounded-2xl px-3 py-3 text-sm font-semibold active:bg-zinc-800 ${scanning ? "bg-emerald-500/20 text-emerald-300" : "bg-zinc-900 text-emerald-400"}`}>
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8v8M11 8v8M14 8v8M17 8v8" />
            </svg>
            {scanning ? "Stop scanning" : "Barcode scan"}
          </button>
          <button type="button" onClick={() => setManual({ barcode: null })} className="flex flex-col items-center gap-1.5 rounded-2xl bg-zinc-900 px-3 py-3 text-sm font-semibold text-emerald-400 active:bg-zinc-800">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Zm9.5-13.5 4 4" />
            </svg>
            Add by hand
          </button>
        </div>
      )}

      {home && category && !searching && (!open || editingSaved) && (
        <div aria-label={CATEGORIES[category].label}>
          {CATEGORIES[category].groups.map((g) => (
            <div key={g}>
              <h2 className="mt-4 text-sm font-semibold text-zinc-400">{g}</h2>
              <FoodResultList foods={CATEGORIES[category].items.filter((x) => x.group === g).map(builtinFood)} q="" meal={building ? "the meal" : meal} onOpen={(f) => (setPicked(f), setServings("1"))} onAdd={(f) => addFood(f)} />
            </div>
          ))}
        </div>
      )}

      {showTabs && (
        <div className="mt-4 flex gap-6 overflow-x-auto border-b border-zinc-800 text-sm" role="tablist" aria-label="Where to find food">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={`-mb-px shrink-0 border-b-2 pb-2.5 ${tab === t.key ? "border-emerald-400 font-semibold text-zinc-100" : "border-transparent text-zinc-400"}`}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {note && !picked && <p className="mt-3 text-sm text-amber-300">{note}</p>}

      {home && searching && (
        <>
          {mine.length > 0 && (
            <>
              <h2 className="mt-4 text-sm font-semibold text-zinc-400">From your history</h2>
              <ul className="mt-2 space-y-2" aria-label="From your history">
                {mine.map((m, i) => (
                  <li key={`${m.name}-${i}`} className="flex items-center gap-2 rounded-2xl bg-zinc-900/70 pl-4 pr-3">
                    <button type="button" onClick={() => (setPicked(itemToFood(m)), setServings("1"))} className="min-w-0 flex-1 py-3 text-left" aria-label={`Details for ${m.name}`}>
                      <FoodInfo brand={m.brand} name={m.name} detail={m.amount_label} calories={m.calories} protein_g={m.protein_g} carbs_g={m.carbs_g} fat_g={m.fat_g} query={q} checked={isChecked(m)} />
                    </button>
                    <PlusButton label={`Add ${m.name} to ${building ? "the meal" : meal}`} onClick={() => addItem(m)} />
                  </li>
                ))}
              </ul>
              {(results.length > 0 || busy) && <h2 className="mt-4 text-sm font-semibold text-zinc-400">Suggestions</h2>}
            </>
          )}
          {loading && (
            <p role="status" className="mt-3 flex items-center gap-2 text-sm text-zinc-400">
              <Spinner />
              Searching...
            </p>
          )}
          {emptyFor && !busy && !loading && !(category && ranked.length > 0) && (
            <div className="mt-3 rounded-xl border border-zinc-800 px-3 py-3 text-sm">
              <p className="text-zinc-300">No foods found for &ldquo;{emptyFor}&rdquo;.</p>
              <p className="mt-1 text-zinc-500">{category ? `Turn off ${CATEGORIES[category].label} to search every food, or try another word.` : "Try another word or scan the barcode."}</p>
              {findCommon(emptyFor).length > 0 && (
                <div className="mt-2">
                  <p className="text-xs text-zinc-500">Common foods (typical values, edit before saving):</p>
                  <ul className="mt-1 space-y-1">
                    {findCommon(emptyFor).map((f) => (
                      <li key={f.name}>
                        <button type="button" onClick={() => setManual({ barcode: null, name: f.name, prefill: f })} className="flex w-full justify-between rounded-lg border border-zinc-800 px-3 py-2 text-left hover:border-emerald-700">
                          <span>{f.name} <span className="text-xs text-zinc-500">· {f.serving}</span></span>
                          <span className="text-xs tabular-nums text-zinc-400">{f.calories} cal</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <button type="button" onClick={() => setManual({ barcode: null, name: emptyFor })} className="mt-2 text-emerald-400 underline">
                Add &ldquo;{emptyFor}&rdquo; by hand
              </button>
            </div>
          )}
          {ranked.length > 0 && (
            <>
              <h2 className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-zinc-400">
                Best matches <CheckedBadge />
                <span className="text-xs font-normal text-zinc-500">= calories match the macros</span>
              </h2>
              <FoodResultList foods={ranked.slice(0, 6)} q={q} meal={building ? "the meal" : meal} onOpen={(f) => (setPicked(f), setServings("1"))} onAdd={(f) => addFood(f)} />
              {ranked.length > 6 && (
                <>
                  <h2 className="mt-5 text-sm font-semibold text-zinc-400">More results</h2>
                  <FoodResultList foods={ranked.slice(6)} q={q} meal={building ? "the meal" : meal} onOpen={(f) => (setPicked(f), setServings("1"))} onAdd={(f) => addFood(f)} />
                </>
              )}
            </>
          )}
        </>
      )}

      {/* One builder, kept mounted (hidden) behind the food details screen so nothing is lost. */}
      {building && (
        <div hidden={!home}>
          {editingSaved && open ? (
            <RecipeBuilder key={open.id} kind={open.kind === "recipe" ? "recipe" : "meal"} editing={open} incoming={incoming} onSaved={onSaved} onDone={() => setEditingSaved(false)} />
          ) : builder ? (
            <RecipeBuilder key={builder} kind={builder} incoming={incoming} onSaved={onSaved} onNamed={setNameSet} onDone={() => (setBuilder(null), setNameSet(false))} />
          ) : null}
        </div>
      )}

      {showTabs && tab === "history" && (
        <div>
          <h2 className="mt-6 text-xl font-semibold">Recently logged</h2>
          <ItemList items={recents.map((item) => ({ item }))} empty="Nothing logged in the last 30 days yet. Search above, or scan a barcode." meal={meal} onAdd={(i) => void reAdd(i)} />
          {frequent.length > 0 && (
            <>
              <h2 className="mt-6 text-xl font-semibold">Most logged</h2>
              <ItemList items={frequent.map((f) => ({ item: f.item, extra: `${f.count}×` }))} empty="" meal={meal} onAdd={(i) => void reAdd(i)} />
            </>
          )}
        </div>
      )}

      {showTabs && tab === "meals" && (
        <div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setBuilder(builder === "meal" ? null : "meal")} className="rounded-2xl bg-zinc-900 px-3 py-4 text-sm font-semibold text-emerald-400 active:bg-zinc-800">
              Create meal
            </button>
            <button type="button" onClick={() => void copyPrevious()} disabled={saving} className="rounded-2xl bg-zinc-900 px-3 py-4 text-sm font-semibold text-emerald-400 active:bg-zinc-800 disabled:opacity-50">
              Copy previous meal
            </button>
          </div>
          <h2 className="mt-6 text-xl font-semibold">My Meals</h2>
          <SavedList items={savedMeals} empty="No meals yet. Tap Create meal, or save one from your diary." meal={meal} saving={saving} portions={portions} setPortions={setPortions} onLog={(m) => void logSaved(m)} onOpen={(m) => (setOpenId(m.id), setEditingSaved(false))} />
          <button type="button" onClick={() => void copyYesterday()} disabled={saving} className={`${btnGhost} mt-6 w-full`}>
            Copy yesterday
          </button>
          <details className="mt-3 rounded-2xl border border-zinc-800 p-3">
            <summary className="cursor-pointer text-sm font-medium text-zinc-300">Copy from another day</summary>
            <label className="mt-2 block text-sm text-zinc-400">
              Day
              <input type="date" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} max={day} className={`${field} mt-1`} />
            </label>
            <label className="mt-2 block text-sm text-zinc-400">
              Copy
              <select value={copyWhat} onChange={(e) => setCopyWhat(e.target.value)} className={`${field} mt-1`}>
                <option value="day">The whole day (every meal)</option>
                {MEALS.map((m) => (
                  <option key={m} value={m}>
                    Their {m}, into my {meal}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" onClick={() => void copy()} disabled={saving || !copyFrom} className={`${btnGhost} mt-3 w-full`}>
              {saving ? "Copying..." : "Copy"}
            </button>
          </details>
        </div>
      )}

      {showTabs && tab === "recipes" && (
        <div>
          <div className="mt-4">
            <button type="button" onClick={() => setBuilder(builder === "recipe" ? null : "recipe")} className="w-full rounded-2xl bg-zinc-900 px-3 py-4 text-sm font-semibold text-emerald-400 active:bg-zinc-800">
              Build a recipe
            </button>
          </div>
          <h2 className="mt-6 text-xl font-semibold">My Recipes</h2>
          <SavedList items={recipes} empty="No recipes yet. Build one from ingredients and split it into portions." meal={meal} saving={saving} portions={portions} setPortions={setPortions} onLog={(m) => void logSaved(m)} onOpen={(m) => (setOpenId(m.id), setEditingSaved(false))} />
        </div>
      )}

      {showTabs && tab === "foods" && (
        <div>
          <h2 className="mt-6 text-xl font-semibold">My Foods</h2>
          <ItemList
            items={favourites.map((f) => ({ item: { ...f.items[0], name: f.name }, id: f.id }))}
            empty={customFoods.length ? "" : "Tap Favourite on a logged food in your diary to keep it here."}
            meal={meal}
            onAdd={(i) => void reAdd(i)}
            onRemove={(id) => {
              const f = favourites.find((x) => x.id === id);
              if (f) void removeSaved(f);
            }}
          />
          {customFoods.length > 0 && (
            <>
              <h3 className="mt-6 text-sm font-semibold text-zinc-400">Foods you entered by hand</h3>
              <ItemList items={customFoods.map((item) => ({ item }))} empty="" meal={meal} onAdd={(i) => void reAdd(i)} />
            </>
          )}
        </div>
      )}

      {home && !searching && open && !editingSaved && (
        <SavedDetail saved={open} meal={meal} saving={saving} onBack={() => setOpenId(null)} onEdit={() => setEditingSaved(true)} onLog={(portionsEaten) => void logSaved(open, portionsEaten)} onDelete={() => void removeSaved(open).then((gone) => gone && setOpenId(null))} onRemoveFood={(i) => void removeFoodFrom(open, i)} />
      )}

      {picked && (
        <FoodOverview addLabel={building ? "Add to meal" : undefined} food={picked} servings={servings} onServings={setServings} meal={meal} meals={MEALS} onMeal={(m) => pickMeal(m as (typeof MEALS)[number])} saving={saving} note={note} onLog={() => void submitPicked()} onBack={() => (setPicked(null), setNote(null))} />
      )}

      {manual && (
        <form
          key={manual.prefill?.name ?? "blank"}
          onSubmit={(e) => {
            e.preventDefault();
            void submitManual(new FormData(e.currentTarget));
          }}
          className="mt-4 space-y-3"
        >
          {manual.barcode && <p className="text-xs text-zinc-500">Barcode {manual.barcode}</p>}
          <Field label="Food name"><input name="name" required defaultValue={manual.name ?? ""} className={field} /></Field>
          <Field label="Brand (optional)"><input name="brand" className={field} /></Field>
          <Field label="Serving size"><input name="serving_label" defaultValue={manual.prefill?.serving ?? ""} placeholder="e.g. 1 bar or 40 g" className={field} /></Field>
          <p className="text-xs text-zinc-500">Nutrition per one serving:</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Calories"><input name="calories" defaultValue={manual.prefill?.calories} type="number" inputMode="decimal" step="any" min="0" required className={field} /></Field>
            <Field label="Protein (g)"><input name="protein_g" defaultValue={manual.prefill?.protein_g} type="number" inputMode="decimal" step="any" min="0" className={field} /></Field>
            <Field label="Carbs (g)"><input name="carbs_g" defaultValue={manual.prefill?.carbs_g} type="number" inputMode="decimal" step="any" min="0" className={field} /></Field>
            <Field label="Fat (g)"><input name="fat_g" defaultValue={manual.prefill?.fat_g} type="number" inputMode="decimal" step="any" min="0" className={field} /></Field>
          </div>
          <input name="servings" type="number" inputMode="decimal" step="0.25" min="0.25" defaultValue="1" className={field} aria-label="Servings eaten" />
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input name="remember" type="checkbox" defaultChecked className="h-4 w-4" />
            Save this food for next time{manual.barcode ? " (linked to the barcode)" : ""}
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => (setManual(null), setNote(null))} className={btnGhost}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? "Adding..." : `Add to ${meal}`}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function SavedDetail({ saved, meal, saving, onBack, onEdit, onLog, onDelete, onRemoveFood }: { saved: SavedFood; meal: string; saving: boolean; onBack: () => void; onEdit: () => void; onLog: (portions: number) => void; onDelete: () => void; onRemoveFood: (index: number) => void }) {
  const [eaten, setEaten] = useState("1");
  const total = sumItems(saved.items);
  const isRecipe = saved.kind === "recipe";
  const per = isRecipe ? perPortion(saved.items, saved.portions) : null;
  const shown = per ?? total;
  return (
    <section aria-label={`${saved.name} details`}>
      <button type="button" onClick={onBack} className="mt-4 text-sm text-zinc-400">
        &larr; Back to {isRecipe ? "My Recipes" : "My Meals"}
      </button>
      <h2 className="mt-2 text-2xl font-semibold">{saved.name}</h2>
      <p className="mt-1 text-sm tabular-nums text-zinc-400">
        {isRecipe ? `Per portion (makes ${saved.portions}): ` : "Total: "}
        {Math.round(shown.calories)} cal · {Math.round(shown.protein_g)}g protein · {Math.round(shown.carbs_g)}g carbs · {Math.round(shown.fat_g)}g fat
      </p>
      <h3 className="mt-5 text-sm font-semibold text-zinc-400">{isRecipe ? "Ingredients" : "Foods"} ({saved.items.length})</h3>
      <p className="mt-1 text-xs text-zinc-500">Slide a food left to remove it.</p>
      <ul className="mt-2 space-y-2">
        {saved.items.map((it, i) => (
          <li key={`${it.name}-${i}`} className="overflow-hidden rounded-2xl bg-zinc-900/70">
            <SwipeRow
              action={
                <button type="button" onClick={() => onRemoveFood(i)} aria-label={`Remove ${it.name} from ${saved.name}`} className="flex w-full items-center justify-center rounded-2xl bg-[#c0392b] text-white shadow-md shadow-black/30 active:bg-[#a93226]">
                  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                  </svg>
                </button>
              }
            >
              <div className="px-4 py-3">
                <FoodInfo brand={it.brand} name={it.name} detail={it.amount_label && it.amount_label !== "again" ? it.amount_label : null} calories={it.calories} protein_g={it.protein_g} carbs_g={it.carbs_g} fat_g={it.fat_g} checked={isChecked(it)} />
              </div>
            </SwipeRow>
          </li>
        ))}
      </ul>
      {isRecipe && (
        <label className="mt-4 flex items-center gap-2 text-sm text-zinc-400">
          Portions eaten
          <input value={eaten} onChange={(e) => setEaten(e.target.value)} type="number" inputMode="decimal" step="0.25" min="0.25" className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100" />
        </label>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" onClick={onEdit} className={btnGhost}>
          Edit
        </button>
        <button type="button" onClick={() => onLog(isRecipe ? Number(eaten) || 1 : 1)} disabled={saving} className={btnPrimary}>
          Add to {meal}
        </button>
      </div>
      <button type="button" onClick={onDelete} className="mt-4 w-full rounded-2xl border border-red-900/60 px-3 py-3 text-center text-sm font-semibold text-red-400 active:bg-red-950/40">
        Delete {isRecipe ? "recipe" : "meal"}
      </button>
    </section>
  );
}

function FoodResultList({ foods, q, meal, onOpen, onAdd }: { foods: Food[]; q: string; meal: string; onOpen: (f: Food) => void; onAdd: (f: Food) => void }) {
  return (
    <ul className="mt-2 space-y-2">
      {foods.map((f, i) => (
        <li key={`${f.barcode ?? f.name}-${i}`} className="flex items-center gap-2 rounded-2xl bg-zinc-900/70 pl-4 pr-3">
          <button type="button" onClick={() => onOpen(f)} className="min-w-0 flex-1 py-3 text-left" aria-label={`Details for ${f.name}`}>
            <FoodInfo brand={f.brand} name={f.name} detail={`${f.source === "custom" ? "Saved · " : ""}${f.servingLabel}`} calories={f.calories} protein_g={f.protein_g} carbs_g={f.carbs_g} fat_g={f.fat_g} query={q} checked={isChecked(f)} />
          </button>
          <PlusButton label={`Add ${f.name} to ${meal}`} onClick={() => onAdd(f)} />
        </li>
      ))}
    </ul>
  );
}

const STARS = [
  [0, -26], [23, -13], [23, 13], [0, 26], [-23, 13], [-23, -13],
] as const;

/** The + button. Tapping it confirms with a check that pops, a burst of sparkles and a little bounce of the whole card. */
function PlusButton({ label, onClick }: { label: string; onClick: () => void }) {
  const [burst, setBurst] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return (
    <button
      type="button"
      onClick={(e) => {
        const card = e.currentTarget.closest("li");
        // A short bounce and green flash on the card (skipped where animations are reduced or unsupported).
        if (card && typeof card.animate === "function" && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
          card.animate([{ transform: "scale(1)" }, { transform: "scale(0.97)", backgroundColor: "rgba(16,185,129,0.22)" }, { transform: "scale(1.015)" }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" });
        }
        setBurst((n) => n + 1);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setBurst(0), 800);
        onClick();
      }}
      aria-label={label}
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-2xl text-emerald-300 active:bg-emerald-500/30"
    >
      <span key={burst} className={burst ? "added-pop" : undefined} aria-hidden="true">
        {burst ? "\u2713" : "+"}
      </span>
      {burst > 0 &&
        STARS.map(([dx, dy], i) => (
          <span key={`${burst}-${i}`} data-testid="added-star" aria-hidden="true" className="added-star pointer-events-none absolute left-1/2 top-1/2 -ml-1 -mt-1 h-2 w-2 rounded-full bg-amber-300" style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px` }} />
        ))}
    </button>
  );
}

function SavedList({ items, empty, meal, saving, portions, setPortions, onLog, onOpen }: { items: SavedFood[]; empty: string; meal: string; saving: boolean; portions: Record<string, string>; setPortions: (f: (p: Record<string, string>) => Record<string, string>) => void; onLog: (m: SavedFood) => void; onOpen: (m: SavedFood) => void }) {
  if (!items.length) return <p className="mt-2 text-sm text-zinc-500">{empty}</p>;
  return (
    <ul className="mt-2 space-y-2">
      {items.map((m) => {
        const per = m.kind === "recipe" ? perPortion(m.items, m.portions) : null;
        const cal = per ? per.calories : m.items.reduce((a, i) => a + i.calories, 0);
        return (
          <li key={m.id} className="rounded-2xl bg-zinc-900/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onOpen(m)} className="min-w-0 flex-1 text-left" aria-label={`Open ${m.name}`}>
                <span className="block truncate font-medium">{m.name}</span>
                <span className="block text-sm text-zinc-500">
                  {m.kind === "recipe" ? `Recipe · ${m.portions} portions · ${Math.round(cal)} cal each` : `${Math.round(cal)} cal, ${m.items.length} food${m.items.length === 1 ? "" : "s"}`}
                </span>
              </button>
              <PlusButton label={`Add ${m.name} to ${meal}`} onClick={() => onLog(m)} />
            </div>
            {m.kind === "recipe" && (
              <label className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
                Portions
                <input value={portions[m.id] ?? "1"} onChange={(e) => setPortions((p) => ({ ...p, [m.id]: e.target.value }))} type="number" inputMode="decimal" step="0.25" min="0.25" disabled={saving} className="w-16 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm text-zinc-100" />
              </label>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ItemList({ items, empty, meal, onAdd, onRemove }: { items: { item: MealItem; extra?: string; id?: string }[]; empty: string; meal: string; onAdd: (i: MealItem) => void; onRemove?: (id: string) => void }) {
  if (!items.length) return empty ? <p className="mt-2 text-sm text-zinc-500">{empty}</p> : null;
  return (
    <ul className="mt-2 space-y-2">
      {items.map(({ item, extra, id }, i) => (
        <li key={`${itemKey(item)}-${i}`} className="flex items-center gap-2 rounded-2xl bg-zinc-900/70 pl-4 pr-3">
          <div className="min-w-0 flex-1 py-3">
            <FoodInfo brand={item.brand} name={item.name} detail={item.amount_label} calories={item.calories} protein_g={item.protein_g} carbs_g={item.carbs_g} fat_g={item.fat_g} extra={extra} checked={isChecked(item)} />
          </div>
          {id && onRemove && (
            <button type="button" onClick={() => onRemove(id)} className="shrink-0 px-1 text-xs text-zinc-500 active:text-red-400" aria-label={`Remove ${item.name} from My Foods`}>
              Remove
            </button>
          )}
          <PlusButton label={`Add ${item.name} to ${meal}`} onClick={() => onAdd(item)} />
        </li>
      ))}
    </ul>
  );
}
