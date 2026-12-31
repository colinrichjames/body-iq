"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/toast";
import { btnPrimary } from "@/components/ui";
import type { FuelSlot } from "@/lib/session-fuel";
import { addNamesToGrocery, undoMake, type MakeResult } from "../nutrition/pantry/actions";
import { logFuel } from "./fuel-actions";

const small = "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80 disabled:opacity-50";
const WHEN: Record<FuelSlot["when"], string> = { before: "Before", during: "During", after: "After", between: "Between" };

export function FuelSlotCard({ slot, day }: { slot: FuelSlot; day: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [i, setI] = useState(0);
  const [deduct, setDeduct] = useState(true);
  const [done, setDone] = useState<MakeResult | null>(null);
  const o = slot.options[i % slot.options.length];
  const short = o.picks.filter((p) => p.short);

  const log = () =>
    start(async () => {
      const res = await logFuel({ day, picks: o.picks.map((p) => ({ pantryId: p.pantryId as string, servings: p.servings })), deduct });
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
      const names = [...o.missing, ...short.map((p) => p.name)];
      const res = await addNamesToGrocery(names);
      if (res.error) return toast(res.error, "error");
      toast(`Added ${res.added} to your grocery list.`);
      router.refresh();
    });

  return (
    <li className="py-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{WHEN[slot.when]}: {slot.timeText}</p>
        {o.picks.length > 0 && <p className="num shrink-0 text-sm text-zinc-300">{o.totals.calories} cal</p>}
      </div>
      <p className="text-sm text-zinc-500">{slot.why}</p>
      {o.picks.length > 0 ? (
        <>
          <ul className="mt-2 space-y-0.5 text-[15px]">
            {o.picks.map((p) => (
              <li key={p.pantryId ?? p.name}>
                {p.name} <span className="text-zinc-400">· {p.label}</span>
                {p.short && <span className="text-zinc-500"> · you have less than this</span>}
                {p.guessed && <span className="text-zinc-500"> · macros estimated</span>}
              </li>
            ))}
          </ul>
          <p className="num mt-1 text-sm text-zinc-400">
            {o.totals.carbs_g} g carbs · {o.totals.protein_g} g protein · {o.totals.fat_g} g fat <span className="text-zinc-500">(goal {slot.goal.carbs} g carbs{slot.goal.protein ? `, ${slot.goal.protein} g protein` : ""})</span>
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-zinc-300">Nothing in your pantry fits. Goal: {slot.goal.carbs} g carbs{slot.goal.protein ? `, ${slot.goal.protein} g protein` : ""}.</p>
      )}
      {o.missing.length > 0 && <p className="mt-1 text-sm text-zinc-400">Missing: {o.missing.join(", ")}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {o.picks.length > 0 && !done && (
          <button type="button" disabled={pending} onClick={log} className={`${btnPrimary} !w-auto px-4 !py-2 text-sm`}>Log it</button>
        )}
        {done && <button type="button" disabled={pending} onClick={undo} className={small}>Undo</button>}
        {slot.options.length > 1 && !done && (
          <button type="button" disabled={pending} onClick={() => setI((i + 1) % slot.options.length)} className={small}>Swap</button>
        )}
        {(o.missing.length > 0 || short.length > 0) && !done && (
          <button type="button" disabled={pending} onClick={addMissing} className={small}>Add missing to grocery list</button>
        )}
      </div>
      {o.picks.length > 0 && !done && (
        <label className="mt-2 flex items-center gap-2 text-sm text-zinc-400">
          <input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} />
          Take it out of the pantry when I log it
        </label>
      )}
      {done && <p className="mt-2 text-sm text-fuel">Logged{done.deductions.length ? " and taken out of the pantry" : ""}.</p>}
    </li>
  );
}
