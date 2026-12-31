"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { isIsoDate } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { syncFoodDay } from "@/lib/food-sync";
import { dbError } from "@/lib/db-error";
import { entriesFor, type MealItem, type SavedFood } from "@/lib/meals";
import { loadGrocery, loadPantry, PANTRY_COLS, toPantry } from "@/lib/pantry-data";
import { isLoc, isSection, isStatus, locationFor, mergeGrocery, optionFor, sameKey, sectionFor, withQty, type Loc, type Section, type Status } from "@/lib/pantry";

type Db = Awaited<ReturnType<typeof requireUser>>["supabase"];
type MacroIn = { calories?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null };

const refresh = () => revalidatePath("/", "layout");
const str = (v: FormDataEntryValue | null, max = 160) => String(v ?? "").trim().slice(0, max);
const qtyOf = (v: unknown, fallback = 1) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 && n <= 9999 ? Math.round(n * 100) / 100 : fallback;
};
const macro = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 20000 ? Math.round(v * 10) / 10 : null);
const macros = (m?: MacroIn | null) => ({ calories: macro(m?.calories), protein_g: macro(m?.protein_g), carbs_g: macro(m?.carbs_g), fat_g: macro(m?.fat_g) });
const dateOrNull = (v: unknown) => (typeof v === "string" && isIsoDate(v) ? v : null);

// --- Pantry ---------------------------------------------------------------------------------------------------------------

export type PantryInput = {
  name: string;
  brand?: string | null;
  location?: string;
  qty?: number;
  status?: string;
  use_by?: string | null;
  staple?: boolean;
  serving_label?: string | null;
  barcode?: string | null;
} & MacroIn;

/** Adds a food. If it is already there, the quantity goes up instead of a second row. */
export async function addPantryItem(input: PantryInput): Promise<{ error: string | null; merged: boolean }> {
  const { supabase, userId } = await requireUser();
  const name = (input.name ?? "").trim().slice(0, 160);
  if (!name) return { error: "Give the food a name.", merged: false };
  const section = sectionFor(name);
  const qty = qtyOf(input.qty, 1);
  const existing = (await loadPantry(supabase)).find((p) => sameKey(p.name, name));
  if (existing) {
    const q = withQty({ qty: existing.qty, status: existing.status }, existing.qty + Math.max(qty, 1));
    const { error } = await supabase
      .from("pantry_items")
      .update({ qty: q.qty, status: q.status === "out" ? "in_stock" : q.status, use_by: dateOrNull(input.use_by) ?? existing.use_by, staple: existing.staple || Boolean(input.staple), updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) return { error: dbError(error, true), merged: true };
    refresh();
    return { error: null, merged: true };
  }
  const status: Status = isStatus(input.status) ? input.status : qty === 0 ? "out" : "in_stock";
  const { error } = await supabase.from("pantry_items").insert({
    user_id: userId,
    name,
    brand: input.brand?.trim().slice(0, 120) || null,
    location: isLoc(input.location) ? input.location : locationFor(section),
    qty: status === "out" ? 0 : qty,
    status,
    use_by: dateOrNull(input.use_by),
    staple: Boolean(input.staple),
    section,
    serving_label: input.serving_label?.trim().slice(0, 60) || null,
    barcode: input.barcode && /^\d{6,14}$/.test(input.barcode) ? input.barcode : null,
    ...macros(input),
  });
  if (error) return { error: dbError(error, true), merged: false };
  refresh();
  return { error: null, merged: false };
}

export async function updatePantryItem(formData: FormData) {
  const { supabase } = await requireUser();
  const id = str(formData.get("id"), 60);
  const name = str(formData.get("name"));
  if (!id || !name) return;
  const location = formData.get("location");
  const section = formData.get("section");
  let qty = qtyOf(formData.get("qty"), 1);
  let status: Status = isStatus(formData.get("status")) ? (formData.get("status") as Status) : "in_stock";
  if (qty === 0) status = "out";
  else if (status === "out") qty = 0;
  await supabase
    .from("pantry_items")
    .update({
      name,
      location: isLoc(location) ? location : "pantry",
      section: isSection(section) ? section : sectionFor(name),
      qty,
      status,
      use_by: dateOrNull(str(formData.get("use_by"), 10)),
      staple: formData.get("staple") === "on",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  refresh();
}

export async function adjustPantryQty(formData: FormData) {
  const { supabase } = await requireUser();
  const id = str(formData.get("id"), 60);
  const delta = Number(formData.get("delta")) || 0;
  const { data } = await supabase.from("pantry_items").select(PANTRY_COLS).eq("id", id).maybeSingle();
  if (!data) return;
  const cur = toPantry(data);
  const next = withQty({ qty: cur.qty, status: cur.status }, cur.qty + delta);
  await supabase.from("pantry_items").update({ ...next, updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

export async function setPantryStatus(formData: FormData) {
  const { supabase } = await requireUser();
  const id = str(formData.get("id"), 60);
  const status = formData.get("status");
  if (!id || !isStatus(status)) return;
  const { data } = await supabase.from("pantry_items").select("qty").eq("id", id).maybeSingle<{ qty: number }>();
  const qty = status === "out" ? 0 : Number(data?.qty) > 0 ? Number(data?.qty) : 1;
  await supabase.from("pantry_items").update({ status, qty, updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

export async function togglePantryStaple(formData: FormData) {
  const { supabase } = await requireUser();
  const id = str(formData.get("id"), 60);
  await supabase.from("pantry_items").update({ staple: formData.get("staple") === "1" }).eq("id", id);
  refresh();
}

export async function deletePantryItem(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("pantry_items").delete().eq("id", str(formData.get("id"), 60));
  refresh();
}

// --- Grocery --------------------------------------------------------------------------------------------------------------

type GroceryIn = { name: string; qty?: number; staple?: boolean; serving_label?: string | null } & MacroIn;

/** One place that adds to the list: a food already on it gets a higher quantity (and unchecked) instead of a new row. */
async function putOnList(supabase: Db, userId: string, list: Awaited<ReturnType<typeof loadGrocery>>, g: GroceryIn): Promise<string | null> {
  const name = g.name.trim().slice(0, 160);
  if (!name) return "Give the food a name.";
  const qty = Math.max(0.01, qtyOf(g.qty, 1));
  const m = mergeGrocery(list, { name, qty });
  if (m.action === "inc") {
    const { error } = await supabase.from("grocery_items").update({ qty: m.qty, checked: false }).eq("id", m.id);
    const hit = list.find((x) => x.id === m.id);
    if (hit) Object.assign(hit, { qty: m.qty, checked: false });
    return error ? dbError(error, true) : null;
  }
  const section = sectionFor(name);
  const row = { user_id: userId, name, qty, section, location: locationFor(section), staple: Boolean(g.staple), serving_label: g.serving_label?.trim().slice(0, 60) || null, ...macros(g) };
  const { data, error } = await supabase.from("grocery_items").insert(row).select("id").maybeSingle<{ id: string }>();
  if (error) return dbError(error, true);
  list.push({ id: data?.id ?? name, name, qty, section, location: row.location, checked: false, staple: row.staple, serving_label: row.serving_label, calories: row.calories, protein_g: row.protein_g, carbs_g: row.carbs_g, fat_g: row.fat_g });
  return null;
}

export async function addGroceryItem(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const list = await loadGrocery(supabase);
  await putOnList(supabase, userId, list, { name: str(formData.get("name")), qty: qtyOf(formData.get("qty"), 1) });
  refresh();
}

/** Missing ingredients, Low/Out staples or a recipe's shopping list, all through here. */
export async function addNamesToGrocery(names: string[], opts?: { staple?: boolean }): Promise<{ error: string | null; added: number }> {
  const { supabase, userId } = await requireUser();
  if (!Array.isArray(names) || !names.length || names.length > 60) return { error: "Nothing to add.", added: 0 };
  const list = await loadGrocery(supabase);
  let added = 0;
  for (const n of names) {
    if (typeof n !== "string") continue;
    const err = await putOnList(supabase, userId, list, { name: n, qty: 1, staple: opts?.staple });
    if (err) return { error: err, added };
    added++;
  }
  refresh();
  return { error: null, added };
}

/** Foods with quantities (a week's shortfall) onto the list: a food already there gets a higher quantity. */
export async function addItemsToGrocery(items: { name: string; qty: number }[]): Promise<{ error: string | null; added: number }> {
  const { supabase, userId } = await requireUser();
  if (!Array.isArray(items) || !items.length || items.length > 80) return { error: "Nothing to add.", added: 0 };
  const list = await loadGrocery(supabase);
  let added = 0;
  for (const i of items) {
    if (!i || typeof i.name !== "string") continue;
    const err = await putOnList(supabase, userId, list, { name: i.name, qty: i.qty });
    if (err) return { error: err, added };
    added++;
  }
  refresh();
  return { error: null, added };
}

/** From a pantry row: restock it (keeps its macros and staple flag). */
export async function restockToGrocery(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const { data } = await supabase.from("pantry_items").select(PANTRY_COLS).eq("id", str(formData.get("id"), 60)).maybeSingle();
  if (!data) return;
  const p = toPantry(data);
  const list = await loadGrocery(supabase);
  await putOnList(supabase, userId, list, { name: p.name, qty: 1, staple: p.staple, serving_label: p.serving_label, calories: p.calories, protein_g: p.protein_g, carbs_g: p.carbs_g, fat_g: p.fat_g });
  refresh();
}

/** A staple suggestion (or any food) goes to the pantry or the list in one tap. */
export async function addStaple(formData: FormData) {
  const name = str(formData.get("name"));
  if (!name) return;
  let item: Partial<MealItem> = {};
  try {
    item = JSON.parse(str(formData.get("item"), 2000) || "{}") as Partial<MealItem>;
  } catch {
    item = {};
  }
  const m = { calories: item.calories ?? null, protein_g: item.protein_g ?? null, carbs_g: item.carbs_g ?? null, fat_g: item.fat_g ?? null };
  if (formData.get("target") === "grocery") {
    const { supabase, userId } = await requireUser();
    const list = await loadGrocery(supabase);
    await putOnList(supabase, userId, list, { name, qty: 1, staple: true, serving_label: item.amount_label ?? null, ...m });
  } else {
    await addPantryItem({ name, qty: 1, staple: true, serving_label: item.amount_label ?? null, brand: item.brand ?? null, ...m });
  }
  refresh();
}

export async function toggleGrocery(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("grocery_items").update({ checked: formData.get("checked") === "1" }).eq("id", str(formData.get("id"), 60));
  refresh();
}

export async function updateGrocery(formData: FormData) {
  const { supabase } = await requireUser();
  const name = str(formData.get("name"));
  const qty = qtyOf(formData.get("qty"), 1);
  if (!name || qty <= 0) return;
  const section = formData.get("section");
  await supabase.from("grocery_items").update({ name, qty, section: isSection(section) ? section : sectionFor(name) }).eq("id", str(formData.get("id"), 60));
  refresh();
}

export async function deleteGrocery(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("grocery_items").delete().eq("id", str(formData.get("id"), 60));
  refresh();
}

export async function clearCheckedGrocery() {
  const { supabase, userId } = await requireUser();
  await supabase.from("grocery_items").delete().eq("user_id", userId).eq("checked", true);
  refresh();
}

/** Checked groceries go into the pantry (quantity added to what is there, staples back to In stock), then leave the list. */
export async function addCheckedToPantry() {
  const { supabase, userId } = await requireUser();
  const checked = (await loadGrocery(supabase)).filter((g) => g.checked);
  if (!checked.length) return;
  const pantry = await loadPantry(supabase);
  for (const g of checked) {
    const hit = pantry.find((p) => sameKey(p.name, g.name));
    if (hit) {
      const base = hit.status === "out" ? 0 : hit.qty;
      await supabase.from("pantry_items").update({ qty: Math.min(9999, base + g.qty), status: "in_stock", staple: hit.staple || g.staple, updated_at: new Date().toISOString() }).eq("id", hit.id);
    } else {
      await supabase.from("pantry_items").insert({ user_id: userId, name: g.name, location: g.location as Loc, qty: g.qty, status: "in_stock", staple: g.staple, section: g.section as Section, serving_label: g.serving_label, calories: g.calories, protein_g: g.protein_g, carbs_g: g.carbs_g, fat_g: g.fat_g });
    }
  }
  await supabase.from("grocery_items").delete().in("id", checked.map((c) => c.id));
  refresh();
}

// --- Cook and log ---------------------------------------------------------------------------------------------------------

export type MakeResult = { error: string | null; day: string; entryIds: string[]; deductions: { id: string; qty: number; status: Status }[] };

/** Logs one serving of a recipe, meal or idea to today. With `deduct`, takes what it used out of the pantry; the result carries what is needed to undo. */
export async function makeMeal(input: { key: string; meal: string; deduct: boolean }): Promise<MakeResult> {
  const { supabase, userId } = await requireUser();
  const day = await getToday();
  const fail = (error: string): MakeResult => ({ error, day, entryIds: [], deductions: [] });
  if (!["breakfast", "lunch", "dinner", "snack"].includes(input.meal)) return fail("Pick a meal.");
  const [pantry, savedRes] = await Promise.all([loadPantry(supabase), supabase.from("saved_foods").select("id,kind,name,portions,items").returns<SavedFood[]>()]);
  const saved = savedRes.data ?? [];
  const opt = optionFor(input.key, saved, pantry, day);
  if (!opt) return fail("That meal isn't available any more.");

  let entries: MealItem[];
  if (opt.kind === "idea") {
    entries = [{ name: opt.name, brand: null, amount_label: "1 serving", calories: opt.macros.calories, protein_g: opt.macros.protein_g, carbs_g: opt.macros.carbs_g, fat_g: opt.macros.fat_g, sodium_mg: null, sugar_g: null, fiber_g: null }];
  } else {
    const s = saved.find((x) => `saved:${x.id}` === input.key);
    if (!s) return fail("That meal isn't available any more.");
    entries = entriesFor({ kind: s.kind, name: s.name, portions: Number(s.portions), items: s.items }, 1);
  }
  const rows = entries.map((i) => ({ user_id: userId, day, meal: input.meal, name: i.name.slice(0, 160), brand: i.brand?.slice(0, 120) || null, amount_label: i.amount_label?.slice(0, 60) || null, calories: i.calories, protein_g: i.protein_g, carbs_g: i.carbs_g, fat_g: i.fat_g, sodium_mg: i.sodium_mg, sugar_g: i.sugar_g, fiber_g: i.fiber_g }));
  const { data: ins, error } = await supabase.from("food_entries").insert(rows).select("id");
  if (error) return fail(dbError(error, true));
  const entryIds = (ins ?? []).map((r) => String(r.id));
  await syncFoodDay(supabase, userId, day);

  const deductions: MakeResult["deductions"] = [];
  if (input.deduct) {
    for (const u of opt.uses) {
      const p = pantry.find((x) => x.id === u.pantryId);
      if (!p) continue;
      const next = withQty({ qty: p.qty, status: p.status }, p.qty - u.servings);
      deductions.push({ id: p.id, qty: p.qty, status: p.status });
      await supabase.from("pantry_items").update({ ...next, updated_at: new Date().toISOString() }).eq("id", p.id);
    }
  }
  refresh();
  return { error: null, day, entryIds, deductions };
}

/** Puts the log entry and the pantry quantities back as they were. */
export async function undoMake(input: { day: string; entryIds: string[]; deductions: { id: string; qty: number; status: string }[] }): Promise<{ error: string | null }> {
  const { supabase, userId } = await requireUser();
  if (!isIsoDate(input.day)) return { error: "Pick a date." };
  if (input.entryIds.length) await supabase.from("food_entries").delete().in("id", input.entryIds);
  for (const d of input.deductions) {
    if (!isStatus(d.status)) continue;
    await supabase.from("pantry_items").update({ qty: qtyOf(d.qty, 0), status: d.status, updated_at: new Date().toISOString() }).eq("id", d.id);
  }
  await syncFoodDay(supabase, userId, input.day);
  refresh();
  return { error: null };
}
