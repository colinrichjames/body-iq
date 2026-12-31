import type { SupabaseClient } from "@supabase/supabase-js";
import { isLoc, isSection, isStatus, type GroceryItem, type PantryItem } from "./pantry";

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export const PANTRY_COLS = "id,name,brand,location,qty,status,use_by,staple,section,serving_label,calories,protein_g,carbs_g,fat_g,barcode";
export const GROCERY_COLS = "id,name,qty,section,location,checked,staple,serving_label,calories,protein_g,carbs_g,fat_g";

type Raw = Record<string, unknown>;

export function toPantry(r: Raw): PantryItem {
  return {
    id: String(r.id),
    name: String(r.name),
    brand: (r.brand as string | null) ?? null,
    location: isLoc(r.location) ? r.location : "pantry",
    qty: Number(r.qty ?? 0),
    status: isStatus(r.status) ? r.status : "in_stock",
    use_by: (r.use_by as string | null) ?? null,
    staple: Boolean(r.staple),
    section: isSection(r.section) ? r.section : "other",
    serving_label: (r.serving_label as string | null) ?? null,
    barcode: (r.barcode as string | null) ?? null,
    calories: num(r.calories),
    protein_g: num(r.protein_g),
    carbs_g: num(r.carbs_g),
    fat_g: num(r.fat_g),
  };
}

export function toGrocery(r: Raw): GroceryItem {
  return {
    id: String(r.id),
    name: String(r.name),
    qty: Number(r.qty ?? 1),
    section: isSection(r.section) ? r.section : "other",
    location: isLoc(r.location) ? r.location : "pantry",
    checked: Boolean(r.checked),
    staple: Boolean(r.staple),
    serving_label: (r.serving_label as string | null) ?? null,
    calories: num(r.calories),
    protein_g: num(r.protein_g),
    carbs_g: num(r.carbs_g),
    fat_g: num(r.fat_g),
  };
}

export async function loadPantry(supabase: SupabaseClient): Promise<PantryItem[]> {
  const { data } = await supabase.from("pantry_items").select(PANTRY_COLS).order("name").limit(1000);
  return (data ?? []).map((r) => toPantry(r as Raw));
}

export async function loadGrocery(supabase: SupabaseClient): Promise<GroceryItem[]> {
  const { data } = await supabase.from("grocery_items").select(GROCERY_COLS).order("created_at").limit(500);
  return (data ?? []).map((r) => toGrocery(r as Raw));
}
