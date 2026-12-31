"use client";

import { ScanBarcode } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { useToast } from "@/components/toast";
import { btnGhost, btnPrimary, field } from "@/components/ui";
import { COMMON_FOODS } from "@/lib/common-foods";
import { isBarcode, type Food } from "@/lib/food";
import { matchItems, type MealItem } from "@/lib/meals";
import { LOCATIONS, LOC_LABEL, STATUSES, STATUS_LABEL, locationFor, sectionFor } from "@/lib/pantry";
import { Scanner } from "../log/scanner";
import { addPantryItem } from "./actions";

type Picked = { name: string; brand: string | null; serving: string | null; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; barcode: string | null };

/** Add a food to the Pantry. Suggests from your own foods (recent, most-logged, favourites, My Foods) and common foods; a barcode scan fills it in from the same lookup the food log uses. */
export function PantryAdd({ picks, defaultStaple = false }: { picks: MealItem[]; defaultStaple?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [loc, setLoc] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pool = useMemo(
    () => [
      ...picks,
      ...COMMON_FOODS.map((c): MealItem => ({ name: c.name, brand: null, amount_label: c.serving, calories: c.calories, protein_g: c.protein_g, carbs_g: c.carbs_g, fat_g: c.fat_g, sodium_mg: null, sugar_g: null, fiber_g: null })),
    ],
    [picks],
  );
  const suggestions = name.trim().length >= 1 && !picked ? matchItems(pool, name, 5) : [];
  const guess = locationFor(sectionFor(name));

  function choose(i: MealItem) {
    setName(i.name);
    setPicked({ name: i.name, brand: i.brand, serving: i.amount_label, calories: i.calories, protein_g: i.protein_g, carbs_g: i.carbs_g, fat_g: i.fat_g, barcode: null });
  }

  const onScan = useCallback(async (code: string) => {
    setScanning(false);
    if (!isBarcode(code)) return setNote("That doesn't look like a barcode.");
    setNote("Looking it up...");
    try {
      const res = await fetch(`/api/food/barcode?code=${encodeURIComponent(code)}`);
      const j = (await res.json()) as { food?: Food | null; notFound?: boolean; error?: string };
      if (j.food) {
        setName(j.food.name);
        setPicked({ name: j.food.name, brand: j.food.brand, serving: j.food.servingLabel, calories: j.food.calories, protein_g: j.food.protein_g, carbs_g: j.food.carbs_g, fat_g: j.food.fat_g, barcode: code });
        setNote(null);
      } else {
        setPicked({ name: "", brand: null, serving: null, calories: null, protein_g: null, carbs_g: null, fat_g: null, barcode: code });
        setNote(j.notFound ? `Barcode ${code} isn't in Open Food Facts. Type its name to add it.` : (j.error ?? "Lookup failed."));
      }
    } catch {
      setNote("No connection. Type the name instead.");
    }
  }, []);

  async function submit(formData: FormData) {
    setError(null);
    const res = await addPantryItem({
      name: name.trim(),
      brand: picked?.brand ?? null,
      location: String(formData.get("location") ?? "") || guess,
      qty: Number(formData.get("qty") ?? 1),
      status: String(formData.get("status") ?? "in_stock"),
      use_by: String(formData.get("use_by") ?? "") || null,
      staple: formData.get("staple") === "on",
      serving_label: picked?.serving ?? null,
      barcode: picked?.barcode ?? null,
      calories: picked?.calories ?? null,
      protein_g: picked?.protein_g ?? null,
      carbs_g: picked?.carbs_g ?? null,
      fat_g: picked?.fat_g ?? null,
    });
    if (res.error) return setError(res.error);
    toast(res.merged ? `${name.trim()} was already here. Quantity raised.` : `Added ${name.trim()}.`);
    setName("");
    setPicked(null);
    setLoc("");
    setNote(null);
    router.refresh();
  }

  return (
    <>
      <form action={submit} className="space-y-3" aria-label="Add to pantry">
        <div className="flex gap-2">
          <input value={name} onChange={(e) => { setName(e.target.value); setPicked(null); }} placeholder="Add a food (eggs, rice, chicken...)" aria-label="Food name" autoComplete="off" required className={field} />
          <button type="button" onClick={() => setScanning(true)} aria-label="Scan a barcode" className={`${btnGhost} shrink-0 px-3`}>
            <ScanBarcode size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        {suggestions.length > 0 && (
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl bg-zinc-800">
            {suggestions.map((s) => (
              <li key={`${s.name}|${s.brand ?? ""}`}>
                <button type="button" onClick={() => choose(s)} className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left active:opacity-70">
                  <span className="truncate">{s.name}{s.brand ? <span className="text-zinc-500"> · {s.brand}</span> : null}</span>
                  <span className="shrink-0 text-xs text-zinc-500">{s.amount_label ?? ""}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {picked && picked.calories !== null && <p className="text-xs text-zinc-500">{Math.round(picked.calories)} cal per {picked.serving ?? "serving"}, used to work out meals.</p>}
        {note && <p className="text-sm text-zinc-400">{note}</p>}
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-400">Where</span>
            <select name="location" value={loc || guess} onChange={(e) => setLoc(e.target.value)} className={field}>
              {LOCATIONS.map((l) => (
                <option key={l} value={l}>{LOC_LABEL[l]}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-400">Servings</span>
            <input name="qty" type="number" inputMode="decimal" min={0} step="any" defaultValue={1} className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-400">Status</span>
            <select name="status" defaultValue="in_stock" className={field}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-400">Use by (optional)</span>
            <input name="use_by" type="date" className={field} />
          </label>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="staple" defaultChecked={defaultStaple} />
          Staple (I buy this often)
        </label>
        {error && <p role="alert" className="text-sm text-zinc-300">{error}</p>}
        <SubmitButton pendingText="Adding..." className={`${btnPrimary} w-full`}>Add to pantry</SubmitButton>
      </form>
      {scanning && <Scanner onCode={onScan} onClose={() => setScanning(false)} />}
    </>
  );
}
