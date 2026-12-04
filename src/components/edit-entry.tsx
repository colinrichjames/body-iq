"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateFoodEntry } from "@/app/(app)/nutrition/log/actions";
import { FoodOverview } from "@/app/(app)/nutrition/log/food-overview";
import { useToast } from "@/components/toast";
import { entryAsFood, type LoggedEntry } from "@/lib/food-entry";

const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

/** The usual food details screen for something already logged: change the serving size, how many, or the meal, and save in place. */
export function EditEntry({ entry, onClose }: { entry: LoggedEntry; onClose: () => void }) {
  const { food, servings: current } = entryAsFood(entry);
  const [servings, setServings] = useState(String(current));
  const [meal, setMeal] = useState(entry.meal);
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  function save() {
    const n = Number(servings);
    if (!(n > 0)) return setNote("Enter how many servings.");
    startTransition(async () => {
      const res = await updateFoodEntry(entry.id, { servings: n, meal });
      if (res.error) return setNote(res.error);
      toast(`Updated ${entry.name}.`);
      router.refresh();
      onClose();
    });
  }

  return <FoodOverview saveLabel="Save changes" food={food} servings={servings} onServings={setServings} meal={meal} meals={MEALS} onMeal={setMeal} saving={pending} note={note} onLog={save} onBack={onClose} />;
}

/** An "Edit" text button for a diary row that opens the editor. */
export function EditEntryButton({ entry }: { entry: LoggedEntry }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="px-2 py-1 text-xs text-zinc-500 active:text-emerald-400" aria-label={`Edit ${entry.name}`}>
        Edit
      </button>
      {open && <EditEntry entry={entry} onClose={() => setOpen(false)} />}
    </>
  );
}
