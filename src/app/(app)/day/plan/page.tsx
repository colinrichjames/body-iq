import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, startOfWeek } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { loadDayData } from "@/lib/day-data";
import { loadSeasonContext } from "@/lib/season-data";
import { SEASON_PHASE_LABEL } from "@/lib/season";
import { dowName, hoursText, weekTotals } from "@/lib/day-plan";
import { SubmitButton } from "@/components/submit-button";
import { btnPrimary, card } from "@/components/ui";
import { SPORT_NAME } from "@/lib/sport";
import { ModeBadge } from "../day-parts";
import { copyLastWeekMeals } from "../meal-actions";

/** Plan next week: look at what the season plan put there, check the work days, copy meals, then shop. Nothing changes until you tap. */
export default async function PlanNextWeek() {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const next = addDays(startOfWeek(today), 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(next, i));
  const [data, ctx, last, nextMeals] = await Promise.all([
    loadDayData(supabase, userId, days),
    loadSeasonContext(supabase, userId, today),
    supabase.from("planned_meals").select("id", { count: "exact", head: true }).gte("day", addDays(next, -7)).lte("day", addDays(next, -1)),
    supabase.from("planned_meals").select("id", { count: "exact", head: true }).gte("day", next).lte("day", addDays(next, 6)),
  ]);
  const sw = ctx.active?.weeks.find((w) => next >= w.weekStart && next <= w.weekEnd) ?? null;
  const sessions = data.workouts.filter((w) => w.workout_date >= days[0] && w.workout_date <= days[6] && w.status !== "skipped");
  const t = weekTotals(sessions);
  const lastCount = last.count ?? 0;
  const nextCount = nextMeals.count ?? 0;
  const back = "/day/plan";

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <Link href="/day?view=week" className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Week</Link>
      <h1 className="display mt-3 text-[34px] font-bold leading-none">Plan next week</h1>
      <p className="mt-1 text-sm text-zinc-400">{formatDay(days[0], { weekday: false })} to {formatDay(days[6], { weekday: false })}</p>

      <section className={`${card} mt-5`} aria-label="1 Training">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">1. Training</p>
        {sw && <p className="mt-1 text-[17px] font-semibold text-train">{SEASON_PHASE_LABEL[sw.phase]} · Week {sw.segWeek} of {sw.segTotal}{sw.note ? ` · ${sw.note}` : ""}</p>}
        {sessions.length === 0 ? (
          <p className="mt-1 text-zinc-400">No sessions planned for next week yet. Fill them from your season plan on Train.</p>
        ) : (
          <>
            <p className="num mt-1 text-zinc-300">{t.sessions} sessions · {hoursText(t.plannedMin)}</p>
            <ul className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800 text-sm">
              {days.map((d) => {
                const ws = sessions.filter((w) => w.workout_date === d);
                return (
                  <li key={d} className="flex items-start justify-between gap-3 py-2">
                    <span className="w-12 shrink-0 text-zinc-400">{dowName(d).slice(0, 3)}</span>
                    <span className="min-w-0 flex-1">{ws.length ? ws.map((w) => `${w.title} (${SPORT_NAME[w.sport] ?? w.sport}${w.planned_duration_min ? `, ${w.planned_duration_min} min` : ""})`).join("; ") : <span className="text-zinc-500">Rest</span>}</span>
                    <ModeBadge w={data.work[d] ?? null} />
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="mt-3 flex gap-5 text-sm">
          <Link href="/workouts" className="text-link">Season plan on Train</Link>
          <Link href={`/day?view=week&d=${next}`} className="text-link">Next week view</Link>
        </div>
      </section>

      <section className={`${card} mt-4`} aria-label="2 Work days">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">2. Work days</p>
        <p className="mt-1 text-sm text-zinc-400">Next week follows your default week. Change any day on its page, or edit the default.</p>
        <Link href="/day/work" className="mt-2 inline-block text-sm text-link">Default week</Link>
      </section>

      <section className={`${card} mt-4`} aria-label="3 Meals">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">3. Meals</p>
        {nextCount > 0 ? (
          <p className="mt-1 text-zinc-300">Next week has <span className="num font-semibold">{nextCount}</span> planned meals. Copying is off so nothing gets doubled.</p>
        ) : lastCount > 0 ? (
          <>
            <p className="mt-1 text-zinc-300">Copy this week&apos;s <span className="num font-semibold">{lastCount}</span> meals, prep flags and servings to next week. You can change any of them after.</p>
            <form action={copyLastWeekMeals} className="mt-3">
              <input type="hidden" name="week" value={next} />
              <input type="hidden" name="back" value={back} />
              <SubmitButton pendingText="Copying..." className={`${btnPrimary} w-full`}>Copy last week&apos;s meals</SubmitButton>
            </form>
          </>
        ) : (
          <p className="mt-1 text-zinc-400">This week has no meals to copy. Plan next week from scratch.</p>
        )}
        <Link href={`/day/meals?d=${next}`} className="mt-3 inline-block text-sm text-link">Open next week&apos;s meals, prep and coverage</Link>
      </section>

      <section className={`${card} mt-4`} aria-label="4 Shop">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">4. Shop</p>
        <p className="mt-1 text-sm text-zinc-400">On the meals page, one tap adds whatever the pantry can&apos;t cover to your grocery list.</p>
        <Link href="/nutrition/pantry" className="mt-2 inline-block text-sm text-link">Pantry and grocery list</Link>
      </section>
    </main>
  );
}
