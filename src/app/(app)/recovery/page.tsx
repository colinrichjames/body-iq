import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { illnessAdvice } from "@/lib/adjust";
import { loadRecoveryView } from "@/lib/recovery-data";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, btnPrimary } from "@/components/ui";
import { dismissAdjustment, moveToTomorrow, skipForRecovery, trimWorkout } from "./actions";
import { getToday } from "@/lib/today";
import { CheckinCard } from "@/components/checkin-card";
import { explainDay, loadBand, toneClass } from "@/lib/recovery";
import { card } from "@/components/ui";

type Activity = {
  id: string;
  sport: string | null;
  title: string | null;
  started_at: string;
  duration_sec: number | null;
  distance_m: number | null;
  avg_hr: number | null;
  training_load: number | null;
};

const mins = (s: number | null) => (s === null ? "" : `${Math.round(s / 60)} min`);

export default async function RecoveryPage() {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const [view, actRes] = await Promise.all([
    loadRecoveryView(supabase, userId, today),
    supabase
      .from("activities")
      .select("id,sport,title,started_at,duration_sec,distance_m,avg_hr,training_load")
      .order("started_at", { ascending: false })
      .limit(20)
      .returns<Activity[]>(),
  ]);
  const { rows: allRows, readiness, adjustments, trends, highlights, load, sleepByPhase, guard, phaseLabel, checkin: todaysCheckin } = view;
  const rows = allRows.slice(0, 14);
  const acts = actRes.data ?? [];
  const advice = readiness ? illnessAdvice(readiness.illness) : [];

  return (
    <main className="mx-auto max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-8">
      <h1 className="text-2xl font-semibold">Recovery</h1>
      <p className="mt-1 text-sm text-zinc-300">Recovery is how you get swole.</p>
      <p className="mt-1 text-sm text-zinc-400">Your Garmin numbers and daily check-ins, scored against your own 7-day baseline.</p>
      <div className="mt-2 flex gap-4 text-sm">
        <Link href="/review" className="text-emerald-400">
          Last week&apos;s review
        </Link>
        <Link href="/fitness" className="text-emerald-400">
          Fitness and form
        </Link>
      </div>
      <div className="mt-4">
        <CheckinCard today={today} existing={todaysCheckin} from="/recovery" />
      </div>

      {rows.length === 0 ? (
        <section className={`mt-5 ${card}`}>
          <p className="text-sm text-zinc-400">No recovery data yet. Save a check-in above to get a readiness call, or connect a watch for sleep, HRV and Body Battery.</p>
          <Link href="/connect" className="mt-2 inline-block text-sm text-emerald-400">
            Connect Garmin and sync
          </Link>
        </section>
      ) : (
        <>
          {readiness && (
            <section className={`mt-5 ${card}`}>
              <p className={`font-medium ${readiness.status === "green" ? "text-emerald-400" : readiness.status === "amber" ? "text-amber-400" : "text-red-400"}`}>
                {readiness.headline}
              </p>
              <p className="mt-1 text-sm text-zinc-300">{readiness.sentence}</p>
              <p className="mt-1 text-xs text-zinc-500">{formatDay(readiness.day)}. Each flag below adds points: 0-1 green, 2-3 amber, 4+ red.</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
                {readiness.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </section>
          )}

          {advice.length > 0 && (
            <section className={`mt-3 ${card}`}>
              <h2 className="text-sm font-medium text-zinc-200">If you are ill</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
                {advice.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </section>
          )}

          {adjustments.length > 0 && (
            <section className={`mt-3 ${card}`}>
              <h2 className="text-sm font-medium text-zinc-200">Suggested for today</h2>
              <ul className="mt-2 divide-y divide-zinc-800">
                {adjustments.map((a) => (
                  <li key={a.key} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm text-zinc-200">{a.text}</p>
                    <p className="text-xs text-zinc-500">{a.reason}</p>
                    <div className="mt-2 flex gap-2">
                      {a.apply && a.workoutId && a.kind === "trim" && (
                        <form action={trimWorkout}>
                          <input type="hidden" name="id" value={a.workoutId} />
                          <SubmitButton className={`${btnPrimary} px-4 py-1.5 text-sm`}>Apply</SubmitButton>
                        </form>
                      )}
                      {a.apply && a.workoutId && a.kind === "skip" && (
                        <form action={skipForRecovery}>
                          <input type="hidden" name="id" value={a.workoutId} />
                          <SubmitButton className={`${btnPrimary} px-4 py-1.5 text-sm`}>Apply</SubmitButton>
                        </form>
                      )}
                      {a.apply && a.workoutId && a.kind === "swap" && (
                        <form action={moveToTomorrow}>
                          <input type="hidden" name="id" value={a.workoutId} />
                          <input type="hidden" name="date" value={view.tomorrow} />
                          <SubmitButton className={`${btnPrimary} px-4 py-1.5 text-sm`}>Apply</SubmitButton>
                        </form>
                      )}
                      <form action={dismissAdjustment}>
                        <input type="hidden" name="key" value={a.key} />
                        <button type="submit" className={`${btnGhost} px-4 py-1.5 text-sm`}>
                          Dismiss
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-zinc-500">Nothing changes until you tap Apply.</p>
            </section>
          )}

          <section className={`mt-3 ${card}`}>
            <h2 className="text-sm font-medium text-zinc-200">Trends</h2>
            <p className="text-xs text-zinc-500">Last 7 days against the 3 weeks before.</p>
            {highlights.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
                {highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-zinc-400">Nothing has moved enough to flag.</p>
            )}
            <ul className="mt-3 divide-y divide-zinc-800 text-sm">
              {trends
                .filter((t) => t.last7 !== null)
                .map((t) => (
                  <li key={t.key} className="flex justify-between gap-3 py-2">
                    <span className="text-zinc-400">{t.label}</span>
                    <span className="text-zinc-200">
                      {t.last7} {t.unit}
                      {t.delta !== null && <span className="ml-2 text-zinc-500">{t.delta > 0 ? "+" : ""}{t.delta}</span>}
                    </span>
                  </li>
                ))}
              <li className="flex justify-between gap-3 py-2">
                <span className="text-zinc-400">Training this week</span>
                <span className="text-zinc-200">
                  {load.last7Min} min
                  {load.pctVsAvg !== null && <span className="ml-2 text-zinc-500">{load.pctVsAvg > 0 ? "+" : ""}{load.pctVsAvg}%</span>}
                </span>
              </li>
              {sleepByPhase.map((p) => (
                <li key={p.phase} className="flex justify-between gap-3 py-2">
                  <span className="text-zinc-400">Sleep in {p.phase}</span>
                  <span className="text-zinc-200">{p.avg} h <span className="text-zinc-500">({p.days} nights)</span></span>
                </li>
              ))}
            </ul>
          </section>

          <section className={`mt-3 ${card}`}>
            <h2 className="text-sm font-medium text-zinc-200">Fat-loss guardrails</h2>
            <p className="text-xs text-zinc-500">{phaseLabel ? `${phaseLabel} phase.` : "No season plan."} A small deficit is for rest and light days in Base only, never at 10% body fat or below.</p>
            <p className="mt-2 text-sm text-zinc-300">{guard.deficitOk ? "A small deficit is allowed today." : "No deficit today."}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-400">
              {[...guard.reasons, ...guard.eatMore].map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </section>

          <h2 className="mt-6 text-sm text-zinc-400">Day by day</h2>
          <div className="mt-2 space-y-3">
            {rows.map((day, i) => (
              <details key={day.day} open={i === 0} className={card}>
                <summary className="cursor-pointer text-sm font-medium">{formatDay(day.day)}</summary>
                <ul className="mt-3 space-y-3">
                  {(day.manual ? [] : explainDay(day, rows.slice(i + 1))).map((m) => (
                    <li key={m.key}>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="text-zinc-400">{m.label}</span>
                        <span className={toneClass[m.tone]}>{m.value}</span>
                      </div>
                      <p className="text-xs text-zinc-500">{m.meaning}</p>
                    </li>
                  ))}
                  {(day.sleep_seconds !== null && day.manual) || day.soreness || day.energy || day.fatigue || day.soreness_areas?.length ? (
                    <li>
                      <div className="flex justify-between gap-3 text-sm">
                        <span className="text-zinc-400">Your check-in</span>
                        <span className="text-zinc-300">
                          {[day.manual && day.sleep_seconds !== null ? `${(day.sleep_seconds / 3600).toFixed(1)} h sleep` : null, day.soreness ? `soreness ${day.soreness}/5` : null, day.energy ? `energy ${day.energy}/5` : null, day.soreness_areas?.length ? `sore: ${day.soreness_areas.join(", ")}` : null, day.fatigue ? `fatigue ${day.fatigue}/5` : null].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    </li>
                  ) : null}
                </ul>
              </details>
            ))}
          </div>

          <h2 className="mt-6 text-sm text-zinc-400">Recent activities</h2>
          <p className="text-xs text-zinc-500">Training load is Garmin&apos;s effort score: under 40 light, 40-89 moderate, 90-149 hard, 150+ very hard.</p>
          <ul className="mt-2 space-y-2">
            {acts.length === 0 && <li className="text-sm text-zinc-500">No activities synced.</li>}
            {acts.map((a) => {
              const band = loadBand(a.training_load);
              return (
                <li key={a.id} className={card}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{a.title || a.sport || "Activity"}</span>
                    <span className={toneClass[band.tone]}>
                      {a.training_load !== null ? `${Math.round(a.training_load)} · ${band.label}` : band.label}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {formatDay(a.started_at.slice(0, 10))}
                    {a.duration_sec ? ` · ${mins(a.duration_sec)}` : ""}
                    {a.distance_m ? ` · ${(a.distance_m / 1609.34).toFixed(1)} mi` : ""}
                    {a.avg_hr ? ` · avg ${a.avg_hr} bpm` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
