"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveFoodSet } from "../log/actions";
import { useToast } from "@/components/toast";
import { btnPrimary } from "@/components/ui";
import type { MakeGroups, MakeOption, Meal } from "@/lib/pantry";
import { addNamesToGrocery, makeMeal, undoMake, type MakeResult } from "./actions";

const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];
const small = "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80 disabled:opacity-50";

function Option({ o, defaultMeal }: { o: MakeOption; defaultMeal: Meal }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [meal, setMeal] = useState<Meal>(o.meals.includes(defaultMeal) || !o.meals.length ? defaultMeal : o.meals[0]);
  const [deduct, setDeduct] = useState(true);
  const [done, setDone] = useState<MakeResult | null>(null);
  const [saved, setSaved] = useState(false);

  const log = () =>
    start(async () => {
      const res = await makeMeal({ key: o.key, meal, deduct });
      if (res.error) return toast(res.error, "error");
      setDone(res);
      router.refresh();
    });
  const undo = () =>
    start(async () => {
      if (!done) return;
      const res = await undoMake({ day: done.day, entryIds: done.entryIds, deductions: done.deductions });
      if (res.error) return toast(res.error, "error");
      setDone(null);
      toast("Undone.");
      router.refresh();
    });
  const addMissing = () =>
    start(async () => {
      const res = await addNamesToGrocery(o.missing);
      if (res.error) return toast(res.error, "error");
      toast(`Added ${res.added} to your grocery list.`);
      router.refresh();
    });
  const save = () =>
    start(async () => {
      const res = await saveFoodSet({ kind: "meal", name: o.name, items: o.items });
      if (res.error) return toast(res.error, "error");
      setSaved(true);
      toast(`Saved "${o.name}" as a meal.`);
    });

  return (
    <li className="py-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{o.name}</p>
        <p className="num shrink-0 text-sm text-zinc-300">{o.estimated ? "~" : ""}{o.macros.calories} cal</p>
      </div>
      <p className="num text-sm text-zinc-400">
        {o.estimated ? "~" : ""}{o.macros.protein_g} P · {o.estimated ? "~" : ""}{o.macros.carbs_g} C · {o.estimated ? "~" : ""}{o.macros.fat_g} F per serving
      </p>
      {o.fit && <p className="mt-1 text-sm text-zinc-400">{o.fit.text}</p>}
      <p className="mt-1 text-sm text-zinc-500">Uses: {o.uses.map((u) => u.label).join(", ")}</p>
      {o.useSoon.length > 0 && <p className="text-sm text-zinc-300">Use soon: {o.useSoon.join(", ")}</p>}
      {o.missing.length > 0 && <p className="text-sm text-zinc-300">Missing {o.missing.length}: {o.missing.join(", ")}</p>}

      {done ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-zinc-800 px-3 py-2">
          <p className="text-sm">Logged to {meal}.{done.deductions.length ? " Pantry updated." : ""}</p>
          <button type="button" onClick={undo} disabled={pending} className={small}>Undo</button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {!o.missing.length && (
            <div className="flex flex-wrap items-center gap-3">
              <select value={meal} onChange={(e) => setMeal(e.target.value as Meal)} aria-label="Meal" className="rounded-lg bg-zinc-700 px-2 py-1.5 text-sm">
                {MEALS.map((m) => (
                  <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                <input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} />
                Take it out of my pantry
              </label>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!o.missing.length && <button type="button" onClick={log} disabled={pending} className={`${btnPrimary} px-4 py-2 text-sm`}>Log this meal</button>}
            {o.missing.length > 0 && <button type="button" onClick={addMissing} disabled={pending} className={`${btnPrimary} px-4 py-2 text-sm`}>Add missing to list</button>}
            {o.kind === "idea" && !saved && <button type="button" onClick={save} disabled={pending} className={small}>Save as meal</button>}
          </div>
        </div>
      )}
    </li>
  );
}

function Group({ title, note, list, defaultMeal }: { title: string; note: string; list: MakeOption[]; defaultMeal: Meal }) {
  if (!list.length) return null;
  return (
    <section className="mt-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="text-sm text-zinc-500">{note}</p>
      <ul className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800">
        {list.map((o) => (
          <Option key={o.key} o={o} defaultMeal={defaultMeal} />
        ))}
      </ul>
    </section>
  );
}

export function MakeList({ groups, left, defaultMeal }: { groups: MakeGroups; left: { calories: number | null; protein: number | null }; defaultMeal: Meal }) {
  const none = !groups.useSoon.length && !groups.makeNow.length && !groups.missing.length;
  return (
    <div>
      <p className="mt-4 text-sm text-zinc-400">
        {left.calories !== null ? `Left today: ${Math.max(0, Math.round(left.calories)).toLocaleString("en-US")} cal${left.protein !== null ? `, ${Math.max(0, Math.round(left.protein))} g protein` : ""}. ` : ""}
        Your saved meals and recipes first, plus simple ideas from what you have. Macros for ideas are estimates (~).
      </p>
      {none && <p className="mt-6 text-zinc-400">Nothing yet. Add a few foods to your pantry (eggs, rice, chicken, bread) and ideas show up here.</p>}
      <Group title="Use soon" note="Uses food that's close to its use-by date." list={groups.useSoon} defaultMeal={defaultMeal} />
      <Group title="Make now" note="Everything is in stock." list={groups.makeNow} defaultMeal={defaultMeal} />
      <Group title="Missing 1-2" note="Short a thing or two. Add what's missing to your list." list={groups.missing} defaultMeal={defaultMeal} />
    </div>
  );
}
