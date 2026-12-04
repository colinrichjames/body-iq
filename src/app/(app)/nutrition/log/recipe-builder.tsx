"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/toast";
import { btnGhost, btnPrimary, field } from "@/components/ui";
import { itemToFood, scaleFood, type Food } from "@/lib/food";
import { perPortion, sumItems, type MealItem, type SavedFood } from "@/lib/meals";
import { saveFoodSet, updateSavedFood } from "./actions";

/** servings is kept as typed so the box can be cleared and retyped; it counts as 0 until it is a number above zero. */
export type Ingredient = { food: Food; servings: string };
const amount = (i: Ingredient) => (Number(i.servings) > 0 ? Number(i.servings) : 0);


/** A saved item back into one serving of a food and how many servings it holds ("2 × 1 cup" is 2 servings of "1 cup"). */
export function ingredientFromItem(i: MealItem): Ingredient {
  const m = /^(\d+(?:\.\d+)?)\s*×\s*(.+)$/.exec(i.amount_label ?? "");
  const n = m && Number(m[1]) > 0 ? Number(m[1]) : 1;
  const unit = m ? m[2] : (i.amount_label && i.amount_label !== "again" ? i.amount_label : "serving");
  const per = (v: number | null) => (v === null ? null : Math.round((v / n) * 100) / 100);
  return { food: { ...itemToFood(i), servingLabel: unit, calories: Math.round((i.calories / n) * 100) / 100, protein_g: per(i.protein_g) ?? 0, carbs_g: per(i.carbs_g) ?? 0, fat_g: per(i.fat_g) ?? 0, sodium_mg: per(i.sodium_mg), sugar_g: per(i.sugar_g), fiber_g: per(i.fiber_g) }, servings: String(n) };
}

const toItem = (i: Ingredient): MealItem => {
  const t = scaleFood(i.food, amount(i));
  return { name: i.food.name, brand: i.food.brand, amount_label: `${amount(i)} × ${i.food.servingLabel}`, calories: t.calories, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g, sodium_mg: t.sodium_mg, sugar_g: t.sugar_g, fiber_g: t.fiber_g };
};

/** Build a recipe from ingredients (picked in the search bar above), split into portions, and save it for logging later. */
export function RecipeBuilder({ onDone, kind = "recipe", editing, incoming, onNamed, onSaved }: { onDone: () => void; /** Called with what was just saved, so the lists can show it before the page refreshes. */ onSaved?: (s: SavedFood) => void; /** Tells the screen whether the name has been saved yet (the search bar shows after). */ onNamed?: (named: boolean) => void; kind?: "meal" | "recipe"; editing?: SavedFood; /** A food picked in the search bar above; each new `n` adds one. */ incoming?: { ingredient: Ingredient; n: number } | null }) {
  const isMeal = kind === "meal";
  const noun = isMeal ? "meal" : "recipe";
  const thing = isMeal ? "food" : "ingredient";
  const aThing = isMeal ? "a food" : "an ingredient";
  const seen = useRef(0);
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState(editing?.name ?? "");
  const [portions, setPortions] = useState(editing ? String(editing.portions) : "4");
  const [list, setList] = useState<Ingredient[]>(() => (editing ? editing.items.map(ingredientFromItem) : []));
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A new meal or recipe is named first; after that the name is shown as the heading and foods are added with the search bar.
  const [named, setNamedState] = useState(Boolean(editing));
  const setNamed = (v: boolean) => (setNamedState(v), onNamed?.(v));

  // Foods picked in the search bar at the top of the screen arrive here.
  useEffect(() => {
    if (!incoming || incoming.n === seen.current) return;
    seen.current = incoming.n;
    setList((l) => [...l, incoming.ingredient]);
  }, [incoming]);


  const items = list.map(toItem);
  const p = Number(portions) > 0 ? Number(portions) : 1;
  const per = items.length ? perPortion(items, p) : null;
  const total = sumItems(items);

  async function save() {
    if (!name.trim()) return setNote(`Give the ${noun} a name.`);
    if (!items.length) return setNote(`Add at least one ${thing}.`);
    if (list.some((i) => amount(i) <= 0)) return setNote("Enter how many servings of each.");
    if (!isMeal && !(Number(portions) > 0)) return setNote("How many portions does it make?");
    setSaving(true);
    const res = editing ? await updateSavedFood(editing.id, { name, portions: isMeal ? 1 : Number(portions), items }) : await saveFoodSet({ kind, name, portions: isMeal ? 1 : Number(portions), items });
    setSaving(false);
    if (res.error) return setNote(res.error);
    toast(`Saved ${name.trim()}.`);
    onSaved?.({ id: editing?.id ?? `new-${kind}-${name.trim().toLowerCase()}`, kind, name: name.trim(), portions: isMeal ? 1 : Number(portions), items });
    router.refresh();
    onDone();
  }

  if (!named) {
    return (
      <div className="mt-3 rounded-xl border border-zinc-800 p-3">
        <p className="text-sm font-medium">{isMeal ? "Create a meal" : "Build a recipe"}</p>
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNote(null);
          }}
          aria-label={isMeal ? "Meal name" : "Recipe name"}
          placeholder={isMeal ? "Meal name, e.g. Usual breakfast" : "Recipe name"}
          className={`${field} mt-2`}
        />
        {note && <p className="mt-2 text-sm text-amber-300">{note}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={onDone} className={btnGhost}>
            Cancel
          </button>
          <button type="button" onClick={() => (name.trim() ? setNamed(true) : setNote(`Give the ${noun} a name.`))} className={btnPrimary}>
            Save name
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-zinc-800 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-base font-semibold">{editing ? `Edit ${name.trim() || noun}` : name.trim()}</p>
        <button type="button" onClick={() => setNamed(false)} className="shrink-0 px-1 text-xs text-zinc-500 active:text-zinc-300">
          Rename
        </button>
      </div>
      {!isMeal && (
        <label className="mt-2 block text-sm text-zinc-400">
          Makes this many portions
          <input value={portions} onChange={(e) => setPortions(e.target.value)} type="number" inputMode="decimal" step="0.5" min="0.5" className={`${field} mt-1`} />
        </label>
      )}

      {list.length > 0 && (
        <ul className="mt-3 divide-y divide-zinc-800">
          {list.map((ing, i) => {
            const t = scaleFood(ing.food, amount(ing));
            return (
              <li key={i} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm">{ing.food.name}</span>
                  <button type="button" onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="shrink-0 px-2 text-xs text-zinc-500 active:text-red-400" aria-label={`Remove ${ing.food.name}`}>
                    Remove
                  </button>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                  <input
                    value={ing.servings}
                    onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, servings: e.target.value } : x)))}
                    onFocus={(e) => e.target.select()}
                    type="number"
                    inputMode="decimal"
                    step="0.25"
                    min="0"
                    aria-label={`Servings of ${ing.food.name}`}
                    className="w-20 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-sm text-zinc-100"
                  />
                  <span>
                    × {ing.food.servingLabel} · {Math.round(t.calories)} cal
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {list.length === 0 && <p className="mt-3 text-sm text-zinc-500">Use the search bar above to add {aThing}.</p>}
      {note && <p className="mt-2 text-sm text-amber-300">{note}</p>}

      {per && isMeal && (
        <p className="mt-3 text-sm tabular-nums text-zinc-300">
          Meal total: {Math.round(total.calories)} cal · {Math.round(total.protein_g)}g protein · {Math.round(total.carbs_g)}g carbs · {Math.round(total.fat_g)}g fat
        </p>
      )}
      {per && !isMeal && (
        <p className="mt-3 text-sm tabular-nums text-zinc-300">
          Per portion: {Math.round(per.calories)} cal · {Math.round(per.protein_g)}g protein · {Math.round(per.carbs_g)}g carbs · {Math.round(per.fat_g)}g fat
          <span className="block text-xs text-zinc-500">Whole recipe {Math.round(total.calories)} cal</span>
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onDone} className={btnGhost}>
          Cancel
        </button>
        <button type="button" onClick={() => void save()} disabled={saving} className={btnPrimary}>
          {saving ? "Saving..." : editing ? "Save changes" : `Save ${noun}`}
        </button>
      </div>
    </div>
  );
}
