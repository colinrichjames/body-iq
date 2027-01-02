import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, startOfWeek } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { loadSeasonContext } from "@/lib/season-data";
import { SEASON_PHASE_LABEL, type SeasonPhase } from "@/lib/season";
import { confidence, formHeadline, formSeries, formState, loadSpike, phaseBands, weekly, type LoadWorkout } from "@/lib/form";
import { FormChart } from "@/components/form-chart";
import { InsightCard } from "@/components/insight-card";
import { card } from "@/components/ui";

const DAYS_BACK = 84;
const DAYS_AHEAD = 56;

export default async function FitnessPage() {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const [wk, ctx] = await Promise.all([
    supabase.from("workouts").select("workout_date,status,sport,title,rpe,actual_duration_min,planned_duration_min").gte("workout_date", addDays(today, -DAYS_BACK - 180)).lte("workout_date", addDays(today, DAYS_AHEAD)).returns<LoadWorkout[]>(),
    loadSeasonContext(supabase, userId, today),
  ]);
  const workouts = wk.data ?? [];
  const series = formSeries(workouts, today, addDays(today, -DAYS_BACK), addDays(today, DAYS_AHEAD));
  const past = series.filter((d) => !d.projected);
  const now = past[past.length - 1] ?? null;
  const weeks = ctx.active?.weeks ?? [];
  const phaseNow = weeks.find((w) => today >= w.weekStart && today <= w.weekEnd)?.phase ?? null;
  const conf = confidence(workouts, today);
  const spike = loadSpike(series, today);
  const rows = weekly(series).slice(-10);
  const phaseOf = (ws: string) => weeks.find((w) => w.weekStart === ws)?.phase as SeasonPhase | undefined;
  const races = ctx.races.map((r) => ({ date: r.date, name: r.name, priority: r.priority }));

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-8">
      <h1 className="text-[34px] font-bold leading-tight">Fitness</h1>
      <p className="mt-1 text-[17px] text-zinc-400">Fitness, fatigue and form from your logged sessions.</p>

      {!now || conf.level === "low" ? (
        <section className={`mt-5 ${card}`}>
          <p className="text-[17px] font-semibold text-zinc-100">Not enough history to score form yet.</p>
          <p className="mt-1 text-sm text-zinc-400">{conf.reason} Finish a couple of weeks of sessions, with an RPE on each, and this fills in. Nothing is estimated from thin air.</p>
          <Link href="/workouts" className="mt-3 inline-block text-sm text-link">
            Open workouts
          </Link>
        </section>
      ) : (
        <div className="mt-5 space-y-4">
          <InsightCard
            pillar="train"
            label="Form"
            headline={formHeadline(now.tsb, phaseNow)}
            confidence={conf}
            sources={["your completed sessions (RPE x minutes)", "your season plan for phases and races"]}
            why={<p>Fitness is a 42-day average of daily load, fatigue a 7-day one, and form is fitness minus fatigue. Above +5 you are fresh, about level in between, below -10 you are carrying fatigue, and below -25 you are deep in it. The dashed part is projected from planned sessions.</p>}
            action={formState(now.tsb) === "loaded" || formState(now.tsb) === "overreached" ? { label: "Adjust this week", href: "/day" } : { label: "See this week", href: "/day" }}
          >
            <dl className="grid grid-cols-3 gap-3 text-center">
              <div>
                <dt className="text-xs text-train">Fitness</dt>
                <dd className="num text-[28px] font-bold leading-tight">{Math.round(now.ctl)}</dd>
              </div>
              <div>
                <dt className="text-xs text-zinc-400">Fatigue</dt>
                <dd className="num text-[28px] font-bold leading-tight">{Math.round(now.atl)}</dd>
              </div>
              <div>
                <dt className="text-xs text-recover">Form</dt>
                <dd className="num text-[28px] font-bold leading-tight">{now.tsb > 0 ? "+" : ""}{Math.round(now.tsb)}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <FormChart series={series} today={today} bands={phaseBands(weeks)} races={races} />
              <p className="mt-1 text-xs text-zinc-500">Shaded weeks are taper, race or recovery. Dotted lines are races (A, B, C). Orange fitness, grey fatigue, indigo form.</p>
            </div>
          </InsightCard>

          {spike && (
            <InsightCard
              pillar="train"
              label="Load spike"
              headline={`Load is up ${spike.pct}% on your recent weeks.`}
              why={<p>The last 7 days add up to {spike.last7}, against an average of {spike.avgPrior} over the 3 weeks before. A jump of more than 30% is where overuse injuries tend to start.</p>}
              sources={["your completed sessions"]}
              action={{ label: "Adjust this week", href: "/day" }}
            />
          )}

          <section className={card} aria-label="By week">
            <p className="text-[17px] font-semibold text-train">By week</p>
            <h2 className="mt-1 text-[22px] font-bold leading-snug text-zinc-100">{weekLine(rows, phaseOf)}</h2>
            <ul className="mt-3 divide-y divide-zinc-800 text-sm">
              {[...rows].reverse().map((w) => (
                <li key={w.weekStart} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-zinc-300">
                    {formatDay(w.weekStart, { weekday: false })}
                    <span className="ml-2 text-xs text-zinc-500">{w.projected ? "planned" : w.weekStart === startOfWeek(today) ? "this week" : ""}{phaseOf(w.weekStart) ? ` ${SEASON_PHASE_LABEL[phaseOf(w.weekStart)!]}` : ""}</span>
                  </span>
                  <span className="num text-zinc-200">
                    {w.load} <span className="text-zinc-500">load</span> · form {w.tsb > 0 ? "+" : ""}{Math.round(w.tsb)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}

function weekLine(rows: ReturnType<typeof weekly>, phaseOf: (ws: string) => SeasonPhase | undefined): string {
  const done = rows.filter((r) => !r.projected);
  const cur = done[done.length - 1];
  const prev = done[done.length - 2];
  if (!cur || !prev || prev.load === 0) return "Weekly load, most recent first.";
  const pct = Math.round(((cur.load - prev.load) / prev.load) * 100);
  const ph = phaseOf(cur.weekStart);
  return `${pct >= 0 ? "Up" : "Down"} ${Math.abs(pct)}% on last week${ph ? ` (${SEASON_PHASE_LABEL[ph]})` : ""}.`;
}
