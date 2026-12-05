import { Check } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay } from "@/lib/dates";
import { PHASE_BG, SeasonTimeline } from "@/components/season-timeline";
import { btnGhost, card } from "@/components/ui";
import { hoursText } from "@/lib/plan-view";
import { raceLabel } from "@/lib/plan";
import { raceRole, SEASON_PHASE_LABEL, timelineText } from "@/lib/season";
import { isStale, loadSeasonContext } from "@/lib/season-data";
import { SEASON_BLURB } from "@/lib/race-phase";
import { getToday } from "@/lib/today";

type Row = { id: string; workout_date: string; title: string; status: string; planned_duration_min: number | null };

/** The whole season: one timeline, each race's role, and every week with its sessions. */
export default async function SeasonPage() {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const ctx = await loadSeasonContext(supabase, userId, today);
  const upcoming = ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const weeks = ctx.active?.weeks ?? [];
  const end = weeks.at(-1)?.weekEnd ?? today;
  const { data } = weeks.length
    ? await supabase.from("workouts").select("id,workout_date,title,status,planned_duration_min").eq("generated", true).gte("workout_date", weeks[0].weekStart).lte("workout_date", end).neq("status", "skipped").order("workout_date").returns<Row[]>()
    : { data: [] as Row[] };
  const rows = data ?? [];
  const stale = isStale(ctx);
  const cur = weeks.find((w) => today >= w.weekStart && today <= w.weekEnd);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/workouts" className="text-sm text-zinc-400">&larr; Train</Link>
      <h1 className="mt-3 text-[28px] font-bold leading-tight">Season plan</h1>
      {weeks.length > 0 && <p className="mt-1 text-zinc-400">{weeks.length} weeks to {formatDay(end, { weekday: false, year: true })}. {timelineText(weeks)}.</p>}

      {stale && (
        <Link href="/season/preview" className="mt-4 block rounded-2xl border border-amber-900 bg-amber-950/30 p-4 text-sm">
          <span className="block font-medium text-amber-300">{ctx.active ? "Your plan is out of date." : "No season plan yet."}</span>
          <span className="block text-zinc-400">Preview what would change.</span>
        </Link>
      )}
      {upcoming.length === 0 && <p className="mt-4 rounded-2xl bg-zinc-900 p-5 text-zinc-400">Off-season. No race ahead, so no sessions are planned. <Link href="/races" className="text-emerald-400 underline">Add a race</Link> and Swole builds the season.</p>}

      {weeks.length > 0 && upcoming.length > 0 && (
        <>
          <section className={`${card} mt-4`} aria-label="Timeline">
            {cur && <p className="text-sm text-zinc-300"><span className="font-semibold text-train">{SEASON_PHASE_LABEL[cur.phase]}</span> now. {SEASON_BLURB[cur.phase]}</p>}
            <SeasonTimeline weeks={weeks} races={upcoming} today={today} />
          </section>
          <section className={`${card} mt-4`} aria-label="Races">
            <h2 className="text-[17px] font-semibold">Races</h2>
            <ul className="mt-2 divide-y divide-zinc-800 text-[15px]">
              {upcoming.map((r) => {
                const role = raceRole(r);
                return (
                  <li key={r.id} className="py-2.5">
                    <Link href={`/races/${r.id}`} className="font-medium">{r.name} <span className="text-sm font-normal text-zinc-500">{raceLabel(r.type)} · {formatDay(r.date, { weekday: false, year: true })}</span></Link>
                    <p className="text-sm text-zinc-400">{role.label}: {role.taper}.</p>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="mt-6" aria-label="Weeks">
            <h2 className="text-[22px] font-bold">Week by week</h2>
            <ul className="mt-2 space-y-2">
              {weeks.map((w) => {
                const mine = rows.filter((s) => s.workout_date >= w.weekStart && s.workout_date <= w.weekEnd);
                const minutes = mine.reduce((a, s) => a + (s.planned_duration_min ?? 0), 0);
                return (
                  <li key={w.weekStart}>
                    <details open={cur && w.index <= cur.index + 1 && w.index >= cur.index} className="rounded-2xl bg-zinc-900">
                      <summary className="cursor-pointer list-none px-4 py-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium"><span className={`mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle ${PHASE_BG[w.phase]}`} />{SEASON_PHASE_LABEL[w.phase]}</span>
                          <span className="text-xs tabular-nums text-zinc-500">{minutes ? hoursText(minutes) : "rest"}</span>
                        </div>
                        <p className="text-xs text-zinc-500">{formatDay(w.weekStart)} to {formatDay(addDays(w.weekStart, 6))}{w.note ? ` · ${w.note}` : ""}</p>
                      </summary>
                      <ul className="divide-y divide-zinc-800/70 border-t border-zinc-800 px-4">
                        {mine.length === 0 && <li className="py-2.5 text-sm text-zinc-500">No sessions.</li>}
                        {mine.map((s) => (
                          <li key={s.id}>
                            <Link href={`/workouts/${s.id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                              <span className="min-w-0">
                                <span className="block text-xs text-zinc-500">{formatDay(s.workout_date, { weekday: true })}</span>
                                <span className={`block truncate ${s.status === "completed" ? "text-zinc-400" : ""}`}>{s.status === "completed" && <Check aria-label="Done" size={14} strokeWidth={2.5} className="mr-1 inline text-emerald-400" />}{s.title}</span>
                              </span>
                              <span className="shrink-0 text-xs tabular-nums text-zinc-500">{s.status === "completed" ? "Done" : s.planned_duration_min ? `${s.planned_duration_min} min` : ""}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
      <Link href="/settings/plan" className={`${btnGhost} mt-6 block text-center`}>Plan preferences</Link>
    </main>
  );
}
