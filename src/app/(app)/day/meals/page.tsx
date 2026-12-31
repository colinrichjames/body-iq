import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, isIsoDate, startOfWeek } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { loadDayData } from "@/lib/day-data";
import { loadPantry } from "@/lib/pantry-data";
import { sanitizeFuel } from "@/lib/fuel-plan";
import { sessionFuel } from "@/lib/session-fuel";
import { IDEAS } from "@/lib/pantry";
import { MEALS, groceryFromCoverage, planFlags, prepList, suggestPrepDay, weekCoverage, type PlannedMeal } from "@/lib/meal-plan";
import { dowName, toMin } from "@/lib/day-plan";
import type { SavedFood } from "@/lib/meals";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, card, field } from "@/components/ui";
import { ModeBadge, small } from "../day-parts";
import { addPlannedMeal, removePlannedMeal, repeatMeal, setPrepDay, togglePrep } from "../meal-actions";
import { AddToGrocery } from "./add-grocery";

export default async function MealsPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const monday = startOfWeek(sp.d && isIsoDate(sp.d) ? sp.d : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const back = `/day/meals?d=${monday}`;

  const [data, pantry, savedRes, mealRes, prepRes] = await Promise.all([
    loadDayData(supabase, userId, days),
    loadPantry(supabase),
    supabase.from("saved_foods").select("id,kind,name,portions,items").returns<SavedFood[]>(),
    supabase.from("planned_meals").select("id,day,meal,source_key,name,servings,prep").gte("day", days[0]).lte("day", days[6]).order("created_at"),
    supabase.from("prep_plans").select("prep_day").eq("week_start", monday).maybeSingle(),
  ]);
  const saved = savedRes.data ?? [];
  const meals: PlannedMeal[] = (mealRes.data ?? []).map((r) => ({ id: String(r.id), day: String(r.day), meal: r.meal as PlannedMeal["meal"], key: String(r.source_key), name: String(r.name), servings: Number(r.servings), prep: Boolean(r.prep) }));

  const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  const training: Record<string, number> = {};
  const extras = [];
  for (const d of days) {
    const ws = data.workouts.filter((w) => w.workout_date === d && w.status !== "skipped" && w.sport !== "mobility");
    training[d] = ws.reduce((n, w) => n + (w.planned_duration_min ?? 0), 0);
    if (d < today || !ws.length) continue;
    const f = sessionFuel({ sessions: ws.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })), pantry, setup, date: d, today, weightLb: setup?.weightLb ?? 170 });
    for (const sl of f.slots) for (const p of sl.options[0]?.picks ?? []) if (p.pantryId) extras.push({ pantryId: p.pantryId, name: p.name, servings: p.servings });
  }

  const coverage = weekCoverage({ meals, saved, pantry, today, extras });
  const buy = groceryFromCoverage(coverage);
  const flags = planFlags({ days, meals, coverage, pantry, today, training });
  const prep = prepList({ meals, saved, pantry, today });
  const prepDay = prepRes.data?.prep_day ? String(prepRes.data.prep_day) : null;
  const prepSuggest = suggestPrepDay({ days, work: data.work, training, today });

  const choices = [...saved.filter((s) => s.kind !== "favorite" && s.items.length).map((s) => ({ key: `saved:${s.id}`, name: s.name })), ...IDEAS.map((i) => ({ key: `idea:${i.id}`, name: i.name }))];

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <div className="flex items-center justify-between">
        <Link href={`/day?view=week&d=${monday}`} className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Week</Link>
        <Link href="/day/plan" className="text-sm text-link">Plan next week</Link>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <h1 className="display text-[34px] font-bold leading-none">Meals</h1>
          <p className="mt-1 text-sm text-zinc-400">{formatDay(days[0], { weekday: false })} to {formatDay(days[6], { weekday: false })}</p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={`/day/meals?d=${addDays(monday, -7)}`} aria-label="Previous week" className="p-2 text-zinc-300"><ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" /></Link>
          <Link href={`/day/meals?d=${addDays(monday, 7)}`} aria-label="Next week" className="p-2 text-zinc-300"><ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" /></Link>
        </div>
      </div>

      <section className={`${card} mt-5`} aria-label="Pantry coverage">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Pantry coverage</p>
        <p className="num mt-1 text-[22px] font-bold">{coverage.pct}%</p>
        <p className="text-sm text-zinc-400">{coverage.total === 0 ? "Plan some meals to check the pantry." : `${coverage.covered} of ${coverage.total} foods covered by what you have. Counts the plan and fuel around sessions.`}</p>
        {buy.length > 0 && (
          <div className="mt-3 space-y-2">
            <ul className="text-sm text-zinc-300">
              {buy.slice(0, 8).map((b) => (
                <li key={b.name}>{b.name} <span className="text-zinc-500">× {b.qty}</span></li>
              ))}
              {buy.length > 8 && <li className="text-zinc-500">and {buy.length - 8} more</li>}
            </ul>
            <AddToGrocery items={buy} />
            <Link href="/nutrition/pantry" className="block text-sm text-link">Open pantry and grocery list</Link>
          </div>
        )}
      </section>

      {flags.length > 0 && (
        <section className={`${card} mt-4`} aria-label="Heads up">
          <p className="font-semibold">Heads up</p>
          <ul className="mt-1 space-y-1 text-sm text-zinc-300">
            {flags.map((f) => (
              <li key={f.text}>{f.text}</li>
            ))}
          </ul>
          {buy.length > 0 && flags.some((f) => f.fix === "grocery") && <div className="mt-3"><AddToGrocery items={buy} label="Fix: add it all to the grocery list" small /></div>}
        </section>
      )}

      <section className="mt-6" aria-label="Plan">
        <h2 className="text-[22px] font-bold">Plan</h2>
        <ol className="mt-2 space-y-3">
          {days.map((d) => {
            const dm = meals.filter((m) => m.day === d);
            return (
              <li key={d}>
                <details className={card} open={d === today}>
                  <summary className="flex cursor-pointer items-center justify-between gap-3">
                    <span className="font-semibold">{dowName(d)} <span className="font-normal text-zinc-400">{formatDay(d, { weekday: false })}</span></span>
                    <span className="flex items-center gap-2">
                      <span className="text-sm text-zinc-500">{dm.length} meal{dm.length === 1 ? "" : "s"}{training[d] ? ` · ${Math.round((training[d] / 60) * 10) / 10} h training` : ""}</span>
                      <ModeBadge w={data.work[d] ?? null} />
                    </span>
                  </summary>
                  {dm.length > 0 && (
                    <ul className="mt-3 divide-y divide-zinc-800 border-y border-zinc-800">
                      {MEALS.flatMap((meal) => dm.filter((m) => m.meal === meal)).map((m) => (
                        <li key={m.id} className="py-3">
                          <p className="font-semibold">{m.name} <span className="font-normal text-zinc-400">· {m.meal}{m.servings !== 1 ? ` · ${m.servings} servings` : ""}{m.prep ? " · prep" : ""}</span></p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <form action={togglePrep}>
                              <input type="hidden" name="id" value={m.id} />
                              <input type="hidden" name="back" value={back} />
                              <input type="hidden" name="prep" value={m.prep ? "0" : "1"} />
                              <button className={small}>{m.prep ? "Not prep" : "Cook ahead"}</button>
                            </form>
                            <form action={repeatMeal} className="flex items-center gap-1">
                              <input type="hidden" name="id" value={m.id} />
                              <input type="hidden" name="back" value={back} />
                              <select name="day" defaultValue={days[Math.min(6, days.indexOf(d) + 1)]} aria-label="Repeat on" className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm">
                                {days.map((x) => <option key={x} value={x}>{dowName(x).slice(0, 3)}</option>)}
                              </select>
                              <button className={small}>Repeat</button>
                            </form>
                            <form action={removePlannedMeal}>
                              <input type="hidden" name="id" value={m.id} />
                              <input type="hidden" name="back" value={back} />
                              <button className="text-sm text-zinc-400 underline">Remove</button>
                            </form>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form action={addPlannedMeal} className="mt-3 space-y-2">
                    <input type="hidden" name="day" value={d} />
                    <input type="hidden" name="back" value={back} />
                    <div className="flex gap-2">
                      <select name="meal" defaultValue="dinner" aria-label="Meal" className={`${field} !w-auto`}>
                        {MEALS.map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                      <input name="servings" type="number" inputMode="decimal" step="0.25" min="0.25" defaultValue="1" aria-label="Servings" className={`${field} !w-20`} />
                    </div>
                    <select name="key" aria-label="Meal to add" className={field} defaultValue="">
                      <option value="" disabled>Add a meal...</option>
                      {choices.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
                    </select>
                    <label className="flex items-center gap-2 text-sm text-zinc-400"><input type="checkbox" name="prep" /> Cook ahead in the prep session</label>
                    <SubmitButton pendingText="Adding..." className={btnGhost}>Add to {dowName(d)}</SubmitButton>
                  </form>
                </details>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-6" aria-label="Meal prep">
        <h2 className="text-[22px] font-bold">Meal prep</h2>
        <form action={setPrepDay} className="mt-2 flex items-end gap-2">
          <input type="hidden" name="week" value={monday} />
          <input type="hidden" name="back" value={back} />
          <label className="block flex-1">
            <span className="mb-1 block text-xs text-zinc-400">Prep day{prepDay ? "" : prepSuggest ? ` (suggested: ${dowName(prepSuggest)}, a free day)` : ""}</span>
            <select name="day" defaultValue={prepDay ?? prepSuggest ?? days[6]} className={field}>
              {days.map((x) => <option key={x} value={x}>{dowName(x)} {formatDay(x, { weekday: false })}</option>)}
            </select>
          </label>
          <SubmitButton pendingText="" className={`${btnGhost} shrink-0`}>Set</SubmitButton>
        </form>
        {prep.length === 0 ? (
          <p className="mt-3 text-zinc-400">Mark meals &ldquo;Cook ahead&rdquo; and the checklist shows up here.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {prep.map((p) => (
              <li key={p.key} className={card}>
                <p className="font-semibold">Cook {p.servings} serving{p.servings === 1 ? "" : "s"} of {p.name}</p>
                {prepDay && <p className="text-sm text-zinc-500">On {dowName(prepDay)}.</p>}
                <ul className="mt-1 list-disc pl-5 text-sm text-zinc-300">
                  {p.lines.map((l) => <li key={l}>{l}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
