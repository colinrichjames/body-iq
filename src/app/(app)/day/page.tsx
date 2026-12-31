import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { addDays, formatDay, isIsoDate, startOfWeek } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { loadDayData } from "@/lib/day-data";
import { loadSeasonContext } from "@/lib/season-data";
import { SEASON_PHASE_LABEL } from "@/lib/season";
import { DAY_LABEL, dayType } from "@/lib/fuel-plan";
import { dayPlan } from "@/lib/targets";
import { sanitizeFuel } from "@/lib/fuel-plan";
import { loadPantry } from "@/lib/pantry-data";
import { loadGuard } from "@/lib/recovery-data";
import { sessionFuel, withoutDeficit } from "@/lib/session-fuel";
import { SPORT_NAME } from "@/lib/sport";
import { StatusBadge } from "@/components/status-badge";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, card, field } from "@/components/ui";
import { buildTimeline, dayFlags, dowName, freeDayTips, hoursText, rangeLabel, suggestMoves, suggestStart, timeLabel, toMin, weekTotals, type Block, type TLWorkout, type WorkDay } from "@/lib/day-plan";
import type { Workout } from "@/lib/types";
import { DayWorkEditor, ModeBadge, SharePanel, Suggestions, ViewHeader, dayHref, small, workSummary } from "./day-parts";
import { FuelSlotCard } from "./fuel-slot";
import { moveToDay, setWorkoutTime, skipWorkout, swapWorkoutTimes } from "./actions";

const toTL = (w: Workout): TLWorkout => ({ id: w.id, title: w.title, sport: w.sport, status: w.status, minutes: w.planned_duration_min ?? w.actual_duration_min, start_time: w.start_time ?? null, slot: w.slot });
const toSug = (w: Workout) => ({ ...toTL(w), date: w.workout_date });
const KIND_DOT: Record<Block["kind"], string> = { work: "bg-zinc-500", commute: "bg-zinc-700", workout: "bg-train", meal: "bg-fuel" };

export default async function DayPage({ searchParams }: { searchParams: Promise<{ view?: string; d?: string }> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const date = sp.d && isIsoDate(sp.d) ? sp.d : today;
  const view = sp.view === "week" ? "week" : "today";
  return view === "week" ? <WeekView supabase={supabase} userId={userId} today={today} date={date} /> : <TodayView supabase={supabase} userId={userId} today={today} date={date} />;
}

type Ctx = { supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]; userId: string; today: string; date: string };

// ------------------------------------------------------------------------------------------------------ Today

async function TodayView({ supabase, userId, today, date }: Ctx) {
  const monday = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [data, pantry, ctx] = await Promise.all([loadDayData(supabase, userId, days), loadPantry(supabase), loadSeasonContext(supabase, userId, today)]);
  const { data: foods } = await supabase.from("food_entries").select("meal,calories").eq("day", date);
  const meals = Object.entries((foods ?? []).reduce<Record<string, number>>((m, f) => ({ ...m, [f.meal as string]: (m[f.meal as string] ?? 0) + Number(f.calories) }), {})).filter(([k]) => k !== "other").map(([meal, calories]) => ({ meal, calories }));

  const own = data.work[date] ?? null;
  const dayWorkouts = data.workouts.filter((w) => w.workout_date === date);
  const live = dayWorkouts.filter((w) => w.status !== "skipped");
  const tl = buildTimeline({ work: own, workouts: live.map(toTL), meals });
  const flags = dayFlags(date, own, live.map(toTL), data.rules);
  const suggestions = suggestMoves({ days, today, workouts: data.workouts.map(toSug), work: data.work, rules: data.rules, dismissed: data.dismissed }).filter((s) => dayWorkouts.some((w) => w.id === s.workoutId));
  const phase = ctx.active?.weeks.find((w) => date >= w.weekStart && date <= w.weekEnd)?.phase ?? null;
  const type = dayType(live);
  const cut = (data.profile?.plan_prefs as { fuel?: { cutKcal?: number } } | null | undefined)?.fuel?.cutKcal ?? 0;
  const guard = await loadGuard(supabase, userId, today, phase, type, cut > 0);
  const noDeficit = !guard.deficitOk;
  const plan = dayPlan(date, dayWorkouts, noDeficit ? withoutDeficit(data.profile) : data.profile);
  const back = dayHref("today", date);
  const setup = sanitizeFuel((data.profile?.plan_prefs as { fuel?: unknown } | null | undefined)?.fuel);
  const fuel = sessionFuel({
    sessions: live.map((w) => ({ id: w.id, title: w.title, sport: w.sport, minutes: w.planned_duration_min ?? w.actual_duration_min ?? 0, start: w.start_time ? toMin(w.start_time) : null })),
    pantry,
    setup,
    date,
    today,
    weightLb: setup?.weightLb ?? 170,
  });
  const timed = live.filter((w) => w.start_time).sort((a, b) => (a.start_time! < b.start_time! ? -1 : 1));
  const source = data.own[date] ? "day" : own ? "default" : "none";
  const title = date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : dowName(date);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <ViewHeader view="today" date={date} title={title} subtitle={formatDay(date, { weekday: true, year: true })} prev={addDays(date, -1)} next={addDays(date, 1)} />

      <section className={`${card} mt-5`} aria-label="Work">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Work</p>
        <p className="mt-1 text-[17px] font-semibold">{workSummary(own)}</p>
        <p className="text-sm text-zinc-500">{source === "day" ? "Set for this day." : source === "default" ? "From your default week." : "Set your default week or this day."}</p>
        <DayWorkEditor day={date} w={own} source={source} back={back} />
      </section>

      <p className="mt-4 text-sm text-zinc-400">
        <span className="font-semibold text-zinc-100">{DAY_LABEL[type]} day</span>
        {plan.today.calories !== null && <> · <span className="num">{Math.round(plan.today.calories).toLocaleString("en-US")}</span> cal{plan.today.protein !== null && <> · <span className="num">{Math.round(plan.today.protein)}</span> g protein</>}</>}
        {plan.planned !== null && plan.adjustment ? <span className="block text-zinc-500">{plan.line}</span> : null}
      </p>

      {flags.length > 0 && (
        <section aria-label="Heads up" className={`${card} mt-4`}>
          <p className="font-semibold">Heads up</p>
          <ul className="mt-1 space-y-1 text-sm text-zinc-300">
            {flags.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}
      <Suggestions items={suggestions} back={back} />

      <section className="mt-6" aria-label="Timeline">
        <h2 className="text-[22px] font-bold">Timeline</h2>
        {tl.blocks.length === 0 ? (
          <p className="mt-2 text-zinc-400">Nothing on the clock yet. Set your work hours and give your sessions a start time.</p>
        ) : (
          <ol className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
            {tl.blocks.map((b, i) => (
              <li key={`${b.kind}${i}`} className="flex items-start gap-3 py-3">
                <span className="num w-[5.5rem] shrink-0 pt-0.5 text-sm text-zinc-400">{timeLabel(b.start)}</span>
                <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${KIND_DOT[b.kind]}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${b.kind === "workout" ? "font-semibold" : "text-zinc-300"}`}>{b.label}</p>
                  <p className="text-sm text-zinc-500">{b.kind === "meal" ? "Typical time" : rangeLabel(b.start, b.end)}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-6" aria-label="Sessions">
        <h2 className="text-[22px] font-bold">Sessions</h2>
        {dayWorkouts.length === 0 && <p className="mt-2 text-zinc-400">No sessions this day.</p>}
        <ul className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
          {dayWorkouts.map((w) => {
            const sug = !w.start_time && w.status === "planned" ? suggestStart({ minutes: w.planned_duration_min, work: own, workouts: live.map(toTL), slot: w.slot }) : null;
            const idx = timed.findIndex((x) => x.id === w.id);
            const neighbour = idx >= 0 ? (timed[idx + 1] ?? timed[idx - 1]) : null;
            return (
              <li key={w.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/workouts/${w.id}`} className="block truncate font-semibold">{w.title}</Link>
                    <p className="text-sm text-zinc-400">
                      {SPORT_NAME[w.sport] ?? w.sport}
                      {w.planned_duration_min ? ` · ${w.planned_duration_min} min` : ""}
                      {w.start_time ? ` · ${timeLabel(toMin(w.start_time))}` : " · no time set"}
                    </p>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
                {w.status !== "skipped" && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm text-link">Time and day</summary>
                    <div className="mt-3 space-y-3">
                      <form action={setWorkoutTime} className="flex items-end gap-2">
                        <input type="hidden" name="id" value={w.id} />
                        <input type="hidden" name="back" value={back} />
                        <label className="block flex-1">
                          <span className="mb-1 block text-xs text-zinc-400">Start time</span>
                          <input type="time" name="start_time" defaultValue={w.start_time?.slice(0, 5) ?? (sug !== null ? `${String(Math.floor(sug / 60)).padStart(2, "0")}:${String(sug % 60).padStart(2, "0")}` : "")} className={field} />
                        </label>
                        <SubmitButton pendingText="" className={`${btnGhost} shrink-0`}>Set</SubmitButton>
                      </form>
                      {sug !== null && <p className="text-xs text-zinc-500">Filled in with the first gap that fits: {timeLabel(sug)}. Tap Set to keep it.</p>}
                      {w.start_time && (
                        <div className="flex flex-wrap gap-2">
                          {[-30, -15, 15, 30].map((n) => (
                            <form key={n} action={setWorkoutTime}>
                              <input type="hidden" name="id" value={w.id} />
                              <input type="hidden" name="back" value={back} />
                              <button name="nudge" value={n} className={small}>{n > 0 ? "+" : "−"}{Math.abs(n)} min</button>
                            </form>
                          ))}
                          {neighbour && (
                            <form action={swapWorkoutTimes}>
                              <input type="hidden" name="a" value={w.id} />
                              <input type="hidden" name="b" value={neighbour.id} />
                              <input type="hidden" name="back" value={back} />
                              <button className={small}>Swap with {neighbour.title}</button>
                            </form>
                          )}
                          <form action={setWorkoutTime}>
                            <input type="hidden" name="id" value={w.id} />
                            <input type="hidden" name="back" value={back} />
                            <button className={small}>Clear time</button>
                          </form>
                        </div>
                      )}
                      <form action={moveToDay} className="flex items-end gap-2">
                        <input type="hidden" name="id" value={w.id} />
                        <input type="hidden" name="back" value={back} />
                        <label className="block flex-1">
                          <span className="mb-1 block text-xs text-zinc-400">Move to another day</span>
                          <input type="date" name="date" defaultValue={w.workout_date} className={field} />
                        </label>
                        <SubmitButton pendingText="" className={`${btnGhost} shrink-0`}>Move</SubmitButton>
                      </form>
                      <div className="flex gap-3 text-sm">
                        {w.status !== "completed" && <Link href={`/workouts/${w.id}`} className="text-link">Open to log it done</Link>}
                        {w.status === "planned" && (
                          <form action={skipWorkout}>
                            <input type="hidden" name="id" value={w.id} />
                            <input type="hidden" name="back" value={back} />
                            <button className="text-zinc-400 underline">Skip it</button>
                          </form>
                        )}
                      </div>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {live.length > 0 && (
        <section className="mt-6" aria-label="Fuel around sessions">
          <h2 className="text-[22px] font-bold">Fuel around sessions</h2>
          <p className="mt-1 text-sm text-zinc-400">
            From your pantry. {noDeficit ? (guard.eatMore[0] ?? guard.reasons[0] ?? "No deficit today: fuel fully.") : DAY_LABEL[type] === "Rest" || DAY_LABEL[type] === "Light" ? "Any small deficit comes off carbs on lighter days only." : "Hard days are fully fuelled."}
          </p>
          {fuel.slots.length === 0 ? (
            <p className="mt-2 text-zinc-400">{fuel.notes[0] ?? "Nothing needed."}</p>
          ) : (
            <>
              <ul className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
                {fuel.slots.map((sl) => (
                  <FuelSlotCard key={sl.id} slot={sl} day={date} />
                ))}
              </ul>
              <p className="num mt-3 text-sm text-zinc-400">
                Around sessions: {fuel.around.calories.toLocaleString("en-US")} cal, {fuel.around.carbs_g} g carbs, {fuel.around.protein_g} g protein.
                {plan.today.calories !== null && (
                  <> Day target {Math.round(plan.today.calories).toLocaleString("en-US")} cal, {Math.max(0, Math.round(plan.today.calories - fuel.around.calories)).toLocaleString("en-US")} left for other meals if you eat all of this.</>
                )}
              </p>
            </>
          )}
        </section>
      )}
      <SharePanel kind="day" anchor={date} />
    </main>
  );
}

// ------------------------------------------------------------------------------------------------------ Week

const kmTo = (km: number, imperial: boolean) => (imperial ? `${(km * 0.621371).toFixed(1)} mi` : `${km.toFixed(1)} km`);
const delta = (a: number, b: number) => (b === 0 ? "" : ` (${a >= b ? "+" : "−"}${hoursText(Math.abs(a - b))} vs last week)`);

async function WeekView({ supabase, userId, today, date }: Ctx) {
  const monday = startOfWeek(date);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const prevDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i - 7));
  const [data, ctx] = await Promise.all([loadDayData(supabase, userId, [...prevDays, ...days]), loadSeasonContext(supabase, userId, today)]);
  const thisWeek = data.workouts.filter((w) => w.workout_date >= days[0] && w.workout_date <= days[6]);
  const lastWeek = data.workouts.filter((w) => w.workout_date >= prevDays[0] && w.workout_date <= prevDays[6]);
  const t = weekTotals(thisWeek);
  const l = weekTotals(lastWeek);
  const imperial = (data.profile?.unit_system ?? "imperial") === "imperial";

  const sw = ctx.active?.weeks.find((w) => days[0] >= w.weekStart && days[0] <= w.weekEnd) ?? ctx.active?.weeks.find((w) => date >= w.weekStart && date <= w.weekEnd) ?? null;
  const upcoming = ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 2);
  const daysTo = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const flagsOf = sw ? [sw.note?.toLowerCase().includes("deload") ? "Deload week" : null, sw.phase === "taper" ? "Taper" : null, sw.phase === "race" ? "Race week" : null].filter(Boolean) : [];

  const suggestions = suggestMoves({ days, today, workouts: thisWeek.map(toSug), work: data.work, rules: data.rules, dismissed: data.dismissed });
  const tips = freeDayTips({ days, today, workouts: thisWeek.map(toSug), work: data.work });
  const back = dayHref("week", date);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <ViewHeader view="week" date={date} title={`${formatDay(days[0], { weekday: false })} to ${formatDay(days[6], { weekday: false })}`} subtitle={days.includes(today) ? "This week" : undefined} prev={addDays(date, -7)} next={addDays(date, 7)} />

      <section className={`${card} mt-5`} aria-label="Season">
        {sw ? (
          <>
            <p className="text-[17px] font-semibold text-train">{SEASON_PHASE_LABEL[sw.phase]} · Week {sw.segWeek} of {sw.segTotal}</p>
            <p className="text-sm text-zinc-400">
              {flagsOf.length > 0 && <>{flagsOf.join(" · ")} · </>}
              Phase load {Math.round(sw.factor * 100)}% of peak
            </p>
          </>
        ) : (
          <p className="text-[17px] font-semibold">No season plan for this week</p>
        )}
        {upcoming.length > 0 && (
          <ul className="mt-2 text-sm text-zinc-400">
            {upcoming.map((r) => (
              <li key={r.id}>
                {r.name}: <span className="num font-semibold text-zinc-100">{daysTo(r.date)}</span> days
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${card} mt-4`} aria-label="Week totals">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Week totals</p>
        <p className="num mt-1 text-[22px] font-bold">{hoursText(t.plannedMin)}<span className="text-sm font-normal text-zinc-400">{delta(t.plannedMin, l.plannedMin)}</span></p>
        <p className="text-sm text-zinc-400">
          {t.done} of {t.sessions} sessions done · <span className="num">{t.completionPct}%</span> complete
        </p>
        <dl className="num mt-3 grid grid-cols-3 gap-3 text-sm">
          {(["swim", "bike", "run"] as const).map((s) => (
            <div key={s}>
              <dt className="text-zinc-500">{SPORT_NAME[s]}</dt>
              <dd className="font-semibold">{hoursText(t.bySport[s].min)}</dd>
              {t.bySport[s].km > 0 && <dd className="text-zinc-400">{kmTo(t.bySport[s].km, imperial)}</dd>}
            </div>
          ))}
          <div>
            <dt className="text-zinc-500">Strength</dt>
            <dd className="font-semibold">{t.strength} session{t.strength === 1 ? "" : "s"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Longest ride</dt>
            <dd className="font-semibold">{t.longestRideMin ? hoursText(t.longestRideMin) : "--"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Longest run</dt>
            <dd className="font-semibold">{t.longestRunMin ? hoursText(t.longestRunMin) : "--"}</dd>
          </div>
        </dl>
        {l.sessions > 0 && <p className="mt-3 text-xs text-zinc-500">Last week: {hoursText(l.plannedMin)}, {l.sessions} sessions, longest ride {l.longestRideMin ? hoursText(l.longestRideMin) : "--"}, longest run {l.longestRunMin ? hoursText(l.longestRunMin) : "--"}.</p>}
      </section>

      <div className="mt-4 flex gap-5 text-sm">
        <Link href={`/day/meals?d=${days[0]}`} className="text-link">Meals, prep and groceries</Link>
        <Link href="/day/plan" className="text-link">Plan next week</Link>
      </div>
      <Suggestions items={suggestions} back={back} />
      {tips.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm text-zinc-400">
          {tips.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}

      <ol className="mt-6 space-y-3" aria-label="Days">
        {days.map((d) => {
          const ws = thisWeek.filter((w) => w.workout_date === d);
          const live = ws.filter((w) => w.status !== "skipped");
          const work: WorkDay | null = data.work[d] ?? null;
          const plan = dayPlan(d, ws, data.profile);
          const flags = dayFlags(d, work, live.map(toTL), data.rules);
          const mins = live.reduce((n, w) => n + (w.planned_duration_min ?? 0), 0);
          return (
            <li key={d}>
              <Link href={dayHref("today", d)} className={`${card} block active:opacity-80 ${d === today ? "ring-1 ring-zinc-500" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">
                    {dowName(d)} <span className="font-normal text-zinc-400">{formatDay(d, { weekday: false })}</span>
                    {d === today && <span className="ml-2 text-xs font-semibold text-zinc-300">Today</span>}
                  </p>
                  <ModeBadge w={work} />
                </div>
                {live.length === 0 ? (
                  <p className="mt-1 text-sm text-zinc-500">Rest</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-sm">
                    {live
                      .slice()
                      .sort((a, b) => (a.start_time ?? "99") < (b.start_time ?? "99") ? -1 : 1)
                      .map((w) => (
                        <li key={w.id} className={w.status === "completed" ? "text-zinc-500" : "text-zinc-200"}>
                          <span className="num text-zinc-400">{w.start_time ? `${timeLabel(toMin(w.start_time))} ` : ""}</span>
                          {w.title}
                          {w.planned_duration_min ? <span className="text-zinc-500"> · {w.planned_duration_min} min</span> : null}
                        </li>
                      ))}
                  </ul>
                )}
                <p className="num mt-2 text-xs text-zinc-500">
                  {DAY_LABEL[dayType(live)]} day{mins ? ` · ${hoursText(mins)} training` : ""}
                  {plan.today.calories !== null ? ` · ${Math.round(plan.today.calories).toLocaleString("en-US")} cal` : ""}
                  {plan.today.protein !== null ? ` · ${Math.round(plan.today.protein)}P ${Math.round(plan.today.carbs ?? 0)}C ${Math.round(plan.today.fat ?? 0)}F` : ""}
                </p>
                {flags.length > 0 && <p className="mt-1 text-xs text-zinc-300">{flags[0]}{flags.length > 1 ? ` (+${flags.length - 1} more)` : ""}</p>}
              </Link>
            </li>
          );
        })}
      </ol>
      <SharePanel kind="week" anchor={monday} />
    </main>
  );
}
