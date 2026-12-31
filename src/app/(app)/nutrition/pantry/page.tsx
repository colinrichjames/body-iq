import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { addDays } from "@/lib/dates";
import { getTimeZone, getToday } from "@/lib/today";
import { hourIn } from "@/lib/reminders";
import { dayPlan } from "@/lib/targets";
import { frequentFoods, recentFoods, type MealItem, type SavedFood } from "@/lib/meals";
import { loadGrocery, loadPantry } from "@/lib/pantry-data";
import { LOCATIONS, LOC_LABEL, SECTIONS, SECTION_LABEL, STATUSES, STATUS_LABEL, filterPantry, groupGrocery, isLoc, isStatus, isUseSoon, mealForHour, restockSuggestions, sortPantry, stapleSuggestions, useByText as useByLabel, whatCanIMake, type GroceryItem, type Loc, type PantryItem, type Status } from "@/lib/pantry";
import type { Profile, Workout } from "@/lib/types";
import { btnGhost, btnPrimary, card, field } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PantryAdd } from "./pantry-add";
import { MakeList } from "./make-list";
import { addCheckedToPantry, addGroceryItem, addStaple, adjustPantryQty, clearCheckedGrocery, deleteGrocery, deletePantryItem, restockToGrocery, setPantryStatus, toggleGrocery, togglePantryStaple, updateGrocery, updatePantryItem } from "./actions";

const small = "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80";
const TABS = [
  { key: "pantry", label: "Pantry" },
  { key: "make", label: "What can I make?" },
  { key: "grocery", label: "Grocery list" },
] as const;
type Tab = (typeof TABS)[number]["key"];

function href(p: { tab?: Tab; loc?: string; status?: string; q?: string }) {
  const u = new URLSearchParams();
  if (p.tab && p.tab !== "pantry") u.set("tab", p.tab);
  if (p.loc) u.set("loc", p.loc);
  if (p.status) u.set("status", p.status);
  if (p.q) u.set("q", p.q);
  const s = u.toString();
  return `/nutrition/pantry${s ? `?${s}` : ""}`;
}

const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800 text-zinc-300"}`;

function StatusBadge({ s }: { s: Status }) {
  return <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">{STATUS_LABEL[s]}</span>;
}

function PantryRow({ p, today }: { p: PantryItem; today: string }) {
  const by = useByLabel(p.use_by, today);
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {p.name}
            {p.staple && <span className="ml-2 text-xs font-semibold text-fuel">Staple</span>}
          </p>
          <p className="text-sm text-zinc-400">
            {LOC_LABEL[p.location]} · <StatusBadge s={p.status} />
            {by && <span className={isUseSoon(p, today) ? " text-zinc-100" : ""}> · {by}</span>}
          </p>
        </div>
        <form action={adjustPantryQty} className="flex shrink-0 items-center gap-2">
          <input type="hidden" name="id" value={p.id} />
          <button name="delta" value="-1" aria-label={`One less ${p.name}`} className="h-9 w-9 rounded-full bg-zinc-700 text-lg font-semibold active:opacity-80">&minus;</button>
          <span className="num w-8 text-center font-semibold">{Math.round(p.qty * 100) / 100}</span>
          <button name="delta" value="1" aria-label={`One more ${p.name}`} className="h-9 w-9 rounded-full bg-zinc-700 text-lg font-semibold active:opacity-80">+</button>
        </form>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm text-link">Edit</summary>
        <div className="mt-2 space-y-3">
          <div className="flex flex-wrap gap-2">
            {STATUSES.map((s) => (
              <form key={s} action={setPantryStatus}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="status" value={s} />
                <button className={chip(p.status === s)}>{STATUS_LABEL[s]}</button>
              </form>
            ))}
            <form action={togglePantryStaple}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="staple" value={p.staple ? "0" : "1"} />
              <button className={chip(p.staple)}>{p.staple ? "Staple: on" : "Make staple"}</button>
            </form>
            {p.status !== "in_stock" && (
              <form action={restockToGrocery}>
                <input type="hidden" name="id" value={p.id} />
                <button className={small}>Add to list</button>
              </form>
            )}
          </div>
          <form action={updatePantryItem} className="grid grid-cols-2 gap-3">
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="status" value={p.status} />
            <label className="col-span-2 block">
              <span className="mb-1 block text-xs text-zinc-400">Name</span>
              <input name="name" defaultValue={p.name} required className={field} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">Where</span>
              <select name="location" defaultValue={p.location} className={field}>
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>{LOC_LABEL[l]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">Servings</span>
              <input name="qty" type="number" inputMode="decimal" min={0} step="any" defaultValue={p.qty} className={field} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">Store section</span>
              <select name="section" defaultValue={p.section} className={field}>
                {SECTIONS.map((s) => (
                  <option key={s} value={s}>{SECTION_LABEL[s]}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">Use by</span>
              <input name="use_by" type="date" defaultValue={p.use_by ?? ""} className={field} />
            </label>
            <label className="col-span-2 flex items-center gap-3 text-sm">
              <input type="checkbox" name="staple" defaultChecked={p.staple} />
              Staple
            </label>
            <SubmitButton pendingText="Saving..." className={`${btnGhost} col-span-2`}>Save changes</SubmitButton>
          </form>
          <form action={deletePantryItem}>
            <input type="hidden" name="id" value={p.id} />
            <button className="text-sm text-zinc-400 underline">Remove from pantry</button>
          </form>
        </div>
      </details>
    </li>
  );
}

function GroceryRow({ g }: { g: GroceryItem }) {
  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <form action={toggleGrocery}>
          <input type="hidden" name="id" value={g.id} />
          <input type="hidden" name="checked" value={g.checked ? "0" : "1"} />
          <button aria-label={g.checked ? `Uncheck ${g.name}` : `Check off ${g.name}`} aria-pressed={g.checked} className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${g.checked ? "border-zinc-100 bg-zinc-100 text-zinc-900" : "border-zinc-600"}`}>
            {g.checked ? "✓" : ""}
          </button>
        </form>
        <p className={`min-w-0 flex-1 truncate ${g.checked ? "text-zinc-500 line-through" : "font-medium"}`}>
          {g.name}
          {g.qty !== 1 && <span className="num text-zinc-400"> × {Math.round(g.qty * 100) / 100}</span>}
        </p>
        <details className="relative">
          <summary className="cursor-pointer list-none px-2 py-1 text-sm text-link">Edit</summary>
          <div className="absolute right-0 z-10 mt-1 w-64 rounded-xl bg-zinc-800 p-3 shadow-none">
            <form action={updateGrocery} className="space-y-2">
              <input type="hidden" name="id" value={g.id} />
              <input name="name" defaultValue={g.name} required aria-label="Name" className={field} />
              <input name="qty" type="number" inputMode="decimal" min={0.01} step="any" defaultValue={g.qty} aria-label="Quantity" className={field} />
              <select name="section" defaultValue={g.section} aria-label="Store section" className={field}>
                {SECTIONS.map((s) => (
                  <option key={s} value={s}>{SECTION_LABEL[s]}</option>
                ))}
              </select>
              <SubmitButton pendingText="Saving..." className={`${btnGhost} w-full`}>Save</SubmitButton>
            </form>
            <form action={deleteGrocery} className="mt-2">
              <input type="hidden" name="id" value={g.id} />
              <button className="text-sm text-zinc-400 underline">Delete</button>
            </form>
          </div>
        </details>
      </div>
    </li>
  );
}

export default async function PantryPage({ searchParams }: { searchParams: Promise<{ tab?: string; loc?: string; status?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "pantry";
  const loc: Loc | null = isLoc(sp.loc) ? sp.loc : null;
  const status: Status | null = isStatus(sp.status) ? sp.status : null;
  const q = (sp.q ?? "").slice(0, 60);

  const { supabase, userId } = await requireUser();
  const [today, tz] = await Promise.all([getToday(), getTimeZone()]);
  const [pantry, grocery] = await Promise.all([loadPantry(supabase), loadGrocery(supabase)]);

  const backHref = "/nutrition";
  const header = (
    <>
      <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-zinc-400">
        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Fuel
      </Link>
      <h1 className="display mt-3 text-[34px] font-bold leading-none">Pantry</h1>
      <nav aria-label="Pantry sections" className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t.key} href={href({ tab: t.key })} aria-current={t.key === tab ? "page" : undefined} className={chip(t.key === tab)}>
            {t.label}
            {t.key === "grocery" && grocery.length > 0 ? ` (${grocery.filter((g) => !g.checked).length})` : ""}
          </Link>
        ))}
      </nav>
    </>
  );

  // ------------------------------------------------------------------ What can I make?
  if (tab === "make") {
    const [{ data: savedRows }, { data: profile }, { data: wk }, { data: eaten }] = await Promise.all([
      supabase.from("saved_foods").select("id,kind,name,portions,items").returns<SavedFood[]>(),
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>(),
      supabase.from("workouts").select("*").eq("workout_date", today).returns<Workout[]>(),
      supabase.from("food_entries").select("calories,protein_g,carbs_g,fat_g").eq("day", today),
    ]);
    const t = dayPlan(today, wk ?? [], profile ?? null).today;
    const sum = (k: "calories" | "protein_g" | "carbs_g" | "fat_g") => (eaten ?? []).reduce((a, f) => a + Number(f[k]), 0);
    const left = {
      calories: t.calories !== null ? t.calories - sum("calories") : null,
      protein: t.protein !== null ? t.protein - sum("protein_g") : null,
      carbs: t.carbs !== null ? t.carbs - sum("carbs_g") : null,
      fat: t.fat !== null ? t.fat - sum("fat_g") : null,
    };
    const hour = hourIn(tz);
    const groups = whatCanIMake({ saved: (savedRows ?? []).map((s) => ({ ...s, portions: Number(s.portions) })), pantry, today, left, hour });
    return (
      <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
        {header}
        <MakeList groups={groups} left={{ calories: left.calories, protein: left.protein }} defaultMeal={mealForHour(hour)} />
      </main>
    );
  }

  // ------------------------------------------------------------------ Grocery list
  if (tab === "grocery") {
    const open = grocery.filter((g) => !g.checked);
    const checked = grocery.filter((g) => g.checked);
    const restock = restockSuggestions(pantry).filter((p) => !grocery.some((g) => g.name.toLowerCase() === p.name.toLowerCase()));
    return (
      <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
        {header}
        <form action={addGroceryItem} className="mt-5 flex gap-2" aria-label="Add to grocery list">
          <input name="name" required placeholder="Add an item" aria-label="Item" autoComplete="off" className={field} />
          <input name="qty" type="number" inputMode="decimal" min={0.01} step="any" defaultValue={1} aria-label="Quantity" className={`${field} !w-20 shrink-0`} />
          <SubmitButton pendingText="" className={`${btnPrimary} shrink-0`}>Add</SubmitButton>
        </form>

        {restock.length > 0 && (
          <section className={`${card} mt-4`}>
            <h2 className="font-semibold">Running low</h2>
            <p className="text-sm text-zinc-400">Staples you marked Low or Out.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {restock.map((p) => (
                <form key={p.id} action={restockToGrocery}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className={small}>+ {p.name}</button>
                </form>
              ))}
            </div>
          </section>
        )}

        {grocery.length === 0 && <p className="mt-6 text-zinc-400">Your list is empty. Add things above, from What can I make?, or from Low and Out staples in your pantry.</p>}
        {groupGrocery(open).map((g) => (
          <section key={g.section} className="mt-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">{SECTION_LABEL[g.section]}</h2>
            <ul className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800">
              {g.items.map((i) => (
                <GroceryRow key={i.id} g={i} />
              ))}
            </ul>
          </section>
        ))}
        {checked.length > 0 && (
          <section className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">In the cart ({checked.length})</h2>
            <ul className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800">
              {checked.map((i) => (
                <GroceryRow key={i.id} g={i} />
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <form action={addCheckedToPantry}>
                <SubmitButton pendingText="Adding..." className={`${btnPrimary} w-full`}>Add checked to pantry</SubmitButton>
              </form>
              <form action={clearCheckedGrocery}>
                <SubmitButton pendingText="Clearing..." className={`${btnGhost} w-full`}>Clear checked</SubmitButton>
              </form>
            </div>
          </section>
        )}
      </main>
    );
  }

  // ------------------------------------------------------------------ Pantry
  const [{ data: recentRows }, { data: savedRows }, { data: customRows }] = await Promise.all([
    supabase.from("food_entries").select("name,brand,amount_label,calories,protein_g,carbs_g,fat_g,sodium_mg,sugar_g,fiber_g,created_at").neq("meal", "other").gte("day", addDays(today, -60)).order("created_at", { ascending: false }).limit(500),
    supabase.from("saved_foods").select("id,kind,name,portions,items").returns<SavedFood[]>(),
    supabase.from("custom_foods").select("name,brand,serving_label,calories,protein_g,carbs_g,fat_g").order("created_at", { ascending: false }).limit(100),
  ]);
  const rows = (recentRows ?? []) as unknown as Parameters<typeof recentFoods>[0];
  const saved = (savedRows ?? []).map((s) => ({ ...s, portions: Number(s.portions) }));
  const customFoods: MealItem[] = (customRows ?? []).map((c) => ({ name: c.name as string, brand: (c.brand as string | null) ?? null, amount_label: c.serving_label as string, calories: Number(c.calories), protein_g: Number(c.protein_g), carbs_g: Number(c.carbs_g), fat_g: Number(c.fat_g), sodium_mg: null, sugar_g: null, fiber_g: null }));
  const frequent = frequentFoods(rows, 30);
  const picks: MealItem[] = [...customFoods, ...saved.filter((s) => s.kind === "favorite").flatMap((s) => s.items), ...frequent.map((f) => f.item), ...recentFoods(rows, 30)];
  const suggestions = stapleSuggestions({ frequent, favourites: saved.filter((s) => s.kind === "favorite"), recipes: saved.filter((s) => s.kind === "recipe"), pantry, limit: 8 });
  const staples = pantry.filter((p) => p.staple);
  const restock = restockSuggestions(pantry);

  const visible = sortPantry(filterPantry(pantry, { loc, status, q }), today);
  const soon = visible.filter((p) => isUseSoon(p, today));
  const rest = visible.filter((p) => !isUseSoon(p, today));

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      {header}

      <section className={`${card} mt-5`}>
        <h2 className="font-semibold">Add food</h2>
        <div className="mt-3">
          <PantryAdd picks={picks} />
        </div>
      </section>

      {(staples.length > 0 || suggestions.length > 0) && (
        <section className={`${card} mt-4`} aria-label="Staples">
          <h2 className="font-semibold">Staples</h2>
          {restock.length > 0 && (
            <div className="mt-2">
              <p className="text-sm text-zinc-400">Restock</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {restock.map((p) => (
                  <form key={p.id} action={restockToGrocery}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className={small}>+ {p.name} ({STATUS_LABEL[p.status].toLowerCase()})</button>
                  </form>
                ))}
              </div>
            </div>
          )}
          {staples.length > 0 && (
            <p className="mt-2 text-sm text-zinc-400">
              Pinned: {staples.map((s) => `${s.name}${s.status === "in_stock" ? "" : ` (${STATUS_LABEL[s.status].toLowerCase()})`}`).join(", ")}
            </p>
          )}
          {suggestions.length > 0 && (
            <div className="mt-3">
              <p className="text-sm text-zinc-400">You buy these a lot</p>
              <ul className="mt-1 divide-y divide-zinc-800">
                {suggestions.map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{s.name}</p>
                      <p className="text-xs text-zinc-500">{s.why}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {(["pantry", "grocery"] as const).map((target) => (
                        <form key={target} action={addStaple}>
                          <input type="hidden" name="name" value={s.name} />
                          <input type="hidden" name="item" value={JSON.stringify(s.item ?? {})} />
                          <input type="hidden" name="target" value={target} />
                          <button className={small}>{target === "pantry" ? "+ Pantry" : "+ List"}</button>
                        </form>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <div className="mt-5 space-y-3">
        <form method="get" action="/nutrition/pantry" className="flex gap-2" role="search">
          {loc && <input type="hidden" name="loc" value={loc} />}
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={q} placeholder="Search your pantry" aria-label="Search your pantry" className={field} />
          <button className={`${btnGhost} shrink-0`}>Search</button>
        </form>
        <div className="flex flex-wrap gap-2" aria-label="Filter by place">
          <Link href={href({ status: status ?? undefined, q })} className={chip(!loc)}>All</Link>
          {LOCATIONS.map((l) => (
            <Link key={l} href={href({ loc: l, status: status ?? undefined, q })} className={chip(loc === l)}>{LOC_LABEL[l]}</Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Filter by status">
          <Link href={href({ loc: loc ?? undefined, q })} className={chip(!status)}>Any status</Link>
          {STATUSES.map((s) => (
            <Link key={s} href={href({ loc: loc ?? undefined, status: s, q })} className={chip(status === s)}>{STATUS_LABEL[s]}</Link>
          ))}
        </div>
      </div>

      {pantry.length === 0 && <p className="mt-6 text-zinc-400">Nothing here yet. Add what&apos;s in your fridge, pantry and freezer, then see what you can make.</p>}
      {pantry.length > 0 && visible.length === 0 && <p className="mt-6 text-zinc-400">Nothing matches. Clear a filter or search.</p>}

      {soon.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Use soon</h2>
          <ul className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800">
            {soon.map((p) => (
              <PantryRow key={p.id} p={p} today={today} />
            ))}
          </ul>
        </section>
      )}
      {(loc ? [loc] : LOCATIONS).map((l) => {
        const list = rest.filter((p) => p.location === l);
        if (!list.length) return null;
        return (
          <section key={l} className="mt-6">
            <h2 className="text-xl font-bold">{LOC_LABEL[l]}</h2>
            <ul className="mt-1 divide-y divide-zinc-800 border-y border-zinc-800">
              {list.map((p) => (
                <PantryRow key={p.id} p={p} today={today} />
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
