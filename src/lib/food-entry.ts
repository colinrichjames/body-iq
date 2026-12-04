import type { Food } from "@/lib/food";

/** A logged food as stored: totals for the whole amount eaten, and a label such as "2 × 1 cup (158 g)". */
export type LoggedEntry = {
  id: string;
  meal: string;
  name: string;
  brand?: string | null;
  amount_label?: string | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  sodium_mg?: number | null;
  sugar_g?: number | null;
  fiber_g?: number | null;
};

/** Splits "2 × 1 cup (158 g)" into the number of servings (2) and one serving's label. No count means 1. */
export function parseAmount(label: string | null | undefined): { n: number; base: string } {
  const text = (label ?? "").trim();
  const m = /^(\d+(?:\.\d+)?)\s*[×x]\s*(.+)$/i.exec(text);
  if (m && Number(m[1]) > 0) return { n: Number(m[1]), base: m[2].trim() };
  return { n: 1, base: text || "1 serving" };
}

/** Grams in one serving when its label says so, e.g. "1 cup (158 g)". */
export function gramsOf(base: string): number | undefined {
  const m = /\((\d+(?:\.\d+)?)\s*g\)/i.exec(base);
  return m ? Number(m[1]) : undefined;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const fmtN = (n: number) => String(Math.round(n * 100) / 100);

/** The same food at a new number of servings: every total scaled, and the label re-counted. */
export function rescaleEntry(e: LoggedEntry, servings: number): { calories: number; protein_g: number; carbs_g: number; fat_g: number; sodium_mg: number | null; sugar_g: number | null; fiber_g: number | null; amount_label: string } {
  const { n, base } = parseAmount(e.amount_label);
  const k = servings / n;
  const opt = (v: number | null | undefined) => (v === null || v === undefined ? null : r1(Number(v) * k));
  return {
    calories: r1(Number(e.calories) * k),
    protein_g: r1(Number(e.protein_g) * k),
    carbs_g: r1(Number(e.carbs_g) * k),
    fat_g: r1(Number(e.fat_g) * k),
    sodium_mg: opt(e.sodium_mg),
    sugar_g: opt(e.sugar_g),
    fiber_g: opt(e.fiber_g),
    amount_label: `${fmtN(servings)} × ${base}`.slice(0, 60),
  };
}

/** The entry as a one-serving Food, so the usual details screen (serving size, servings, macros) can show it. */
export function entryAsFood(e: LoggedEntry): { food: Food; servings: number } {
  const { n, base } = parseAmount(e.amount_label);
  const per = (v: number | null | undefined) => (v === null || v === undefined ? null : r1(Number(v) / n));
  return {
    servings: n,
    food: {
      source: "custom",
      barcode: null,
      name: e.name,
      brand: e.brand ?? null,
      servingLabel: base,
      grams: gramsOf(base),
      calories: r1(Number(e.calories) / n),
      protein_g: r1(Number(e.protein_g) / n),
      carbs_g: r1(Number(e.carbs_g) / n),
      fat_g: r1(Number(e.fat_g) / n),
      sodium_mg: per(e.sodium_mg),
      sugar_g: per(e.sugar_g),
      fiber_g: per(e.fiber_g),
    },
  };
}
