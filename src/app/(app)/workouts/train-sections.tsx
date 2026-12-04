import { Activity, Bike, ChevronRight, Dumbbell, Flame, Footprints, PersonStanding, Waves, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { GarminSyncCard } from "@/components/garmin-sync-card";
import { loadGarminStatus } from "@/lib/garmin-status";
import { addDays, diffDays, formatDay, startOfSundayWeek } from "@/lib/dates";
import { getTimeZone } from "@/lib/today";
import { stackingWarnings } from "@/lib/stacking";
import { displayMinutes, weekSummary } from "@/lib/week";
import { realignPlan } from "../races/actions";
import { acceptAdaptation, adaptMissed, dismissAdaptation } from "./actions";
import { adaptationOffer } from "@/lib/missed-offer";
import { planMissed } from "@/lib/adherence";
import { phaseInfo, planStartFrom } from "@/lib/race-phase";
import { raceLabel } from "@/lib/plan";
import { SPORT_NAME } from "@/lib/sport";
import { keyMetric, pickSteps, planCounts, sessionSummary, weekdayShort } from "@/lib/train";
import type { DailyHealth, Race, Workout } from "@/lib/types";
import { WeekBoard } from "./week-board";

const SPORT_LABEL = SPORT_NAME;
const SPORT_ICON: Record<string, LucideIcon> = { run: Footprints, bike: Bike, swim: Waves, strength: Dumbbell, hyrox: Flame, mobility: PersonStanding, other: Activity };

/** Everything the older sections of this page need: the last ~90 days and the week around the anchor, loaded once per request. */
const loadHistory = cache(async (today: string, anchor: string) => {
  const { supabase } = await requireUser();
  const weekStart = startOfSundayWeek(anchor);
  const weekEnd = addDays(weekStart, 6);
  const from = [addDays(weekStart, -1), addDays(today, -89)].sort()[0];
  const { data } = await supabase
    .from("workouts")
    .select("*")
    .gte("workout_date", from)
    .lte("workout_date", [addDays(weekEnd, 1), addDays(today, 7)].sort().at(-1)!)
    .order("workout_date")
    .order("created_at")
    .returns<Workout[]>();
  const { data: raceRows } = await supabase.from("races").select("id,race_date");
  return { history: data ?? [], raceRows: raceRows ?? [], weekStart, weekEnd };
});

function Section({ title, children, quiet = false }: { title: string; children: React.ReactNode; quiet?: boolean }) {
  return (
    <section aria-label={title} className="mt-8">
      <h2 className={quiet ? "text-[17px] font-semibold text-zinc-400" : "text-[22px] font-bold"}>{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** 2. Today's sessions: one card each with a Start button. Rendered first, with no data beyond today's rows. */
export function TodaySessions({ todays }: { todays: Workout[] }) {
  if (todays.length === 0) {
    return (
      <div className="rounded-2xl bg-zinc-900 p-5">
        <p className="text-[17px] font-semibold">Rest day.</p>
        <p className="mt-1 text-zinc-400">Recovery is how you get swole.</p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {todays.map((w) => {
        const Icon = SPORT_ICON[w.sport] ?? Activity;
        const done = w.status === "completed";
        return (
          <li key={w.id} className="flex items-center gap-4 rounded-2xl bg-zinc-900 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-train">
              <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <Link href={`/workouts/${w.id}`} className="min-w-0 flex-1">
              <span className="block truncate text-[17px] font-semibold">{w.title}</span>
              <span className="block truncate text-sm text-zinc-400">{sessionSummary(w)}</span>
            </Link>
            {done ? (
              <span className="shrink-0 rounded-full bg-zinc-700 px-3 py-1.5 text-sm text-zinc-300">Done</span>
            ) : (
              <Link href={`/workouts/${w.id}/start`} className="shrink-0 rounded-xl bg-train px-5 py-2.5 font-semibold text-ink active:opacity-80">
                {w.status === "in_progress" ? "Resume" : "Start"}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Tile({ label, children, foot }: { label: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-2xl bg-zinc-900 p-4">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="num mt-2 flex items-baseline gap-1 leading-none">{children}</p>
      <div className="mt-2 min-h-4 text-xs text-zinc-500">{foot}</div>
    </div>
  );
}
const Big = ({ children }: { children: React.ReactNode }) => <span className="display text-[28px] font-bold">{children}</span>;
const Unit = ({ children }: { children: React.ReactNode }) => <span className="text-sm font-semibold text-zinc-400">{children}</span>;

/** 3. At a glance: steps today, workouts in the last 7 days, this week's plan. No charts. */
export async function GlanceSection({ today }: { today: string }) {
  const { supabase } = await requireUser();
  const weekStart = startOfSundayWeek(today);
  const [healthRes, doneRes, planRes] = await Promise.all([
    supabase.from("daily_health").select("day,steps").not("steps", "is", null).order("day", { ascending: false }).limit(3).returns<Pick<DailyHealth, "day" | "steps">[]>(),
    supabase.from("workouts").select("id", { count: "exact", head: true }).eq("status", "completed").gte("workout_date", addDays(today, -6)).lte("workout_date", today),
    supabase.from("workouts").select("status").eq("generated", true).gte("workout_date", weekStart).lte("workout_date", addDays(weekStart, 6)).returns<Pick<Workout, "status">[]>(),
  ]);
  const steps = pickSteps(healthRes.data ?? [], today);
  const plan = planCounts(planRes.data ?? []);
  return (
    <Section title="At a glance">
      <div className="grid grid-cols-3 gap-3">
        <Tile
          label="Steps today"
          foot={steps ? (steps.stale ? "last synced" : null) : <Link href="/connect" className="text-link">Connect Garmin</Link>}
        >
          {steps ? <Big>{steps.value.toLocaleString("en-US")}</Big> : <Big>&mdash;</Big>}
        </Tile>
        <Tile label="Last 7 days">
          <Big>{doneRes.count ?? 0}</Big>
          <Unit>workouts</Unit>
        </Tile>
        <Tile label="This week's plan" foot={plan.planned === 0 ? "No plan this week" : null}>
          {plan.planned === 0 ? (
            <Big>&mdash;</Big>
          ) : (
            <>
              <Big>{plan.done}</Big>
              <Unit>of {plan.planned}</Unit>
            </>
          )}
        </Tile>
      </div>
    </Section>
  );
}

/** Plan prompts that already existed on this page (suggestions, missed sessions). They stay, grouped with the plan. */
async function PlanPrompts({ today, anchor }: { today: string; anchor: string }) {
  const { history, raceRows } = await loadHistory(today, anchor);
  const missedByRace = new Map<string, number>();
  for (const w of history) {
    if (w.status === "planned" && w.race_id && w.workout_date < today && w.workout_date >= addDays(today, -13)) {
      missedByRace.set(w.race_id, (missedByRace.get(w.race_id) ?? 0) + 1);
    }
  }
  const realign = [...missedByRace.entries()].find(([, n]) => n >= 3) ?? null;
  const raceDates = Object.fromEntries(raceRows.map((r) => [r.id as string, r.race_date as string]));
  const missedPlan = planMissed(history, today, raceDates);
  const offer = adaptationOffer(history, today, raceDates);
  return (
    <div className="space-y-3">
      {offer && (
        <section className="rounded-2xl border border-emerald-900 bg-emerald-950/20 p-4 text-sm" aria-label="Plan suggestion">
          <p className="font-medium text-emerald-300">{offer.headline}</p>
          <p className="mt-1 text-zinc-300">{offer.detail}</p>
          <p className="mt-1 text-xs text-zinc-500">Nothing changes unless you accept.</p>
          <div className="mt-3 flex gap-2">
            <form action={acceptAdaptation}>
              <input type="hidden" name="id" value={offer.id} />
              <button type="submit" className="rounded-xl bg-emerald-500 px-3 py-2 font-medium text-ink active:bg-emerald-400">
                {offer.kind === "move" ? "Accept: move it" : offer.kind === "trim" ? `Accept: trim ${offer.trimPct}%` : "Accept: drop it"}
              </button>
            </form>
            <form action={dismissAdaptation}>
              <input type="hidden" name="id" value={offer.id} />
              <button type="submit" className="rounded-xl border border-zinc-700 px-3 py-2 text-zinc-200 active:bg-zinc-800">
                Dismiss
              </button>
            </form>
          </div>
        </section>
      )}

      {missedPlan.missed.length > 0 && (
        <section className="rounded-2xl border border-amber-900 bg-amber-950/30 p-4 text-sm">
          <p className="font-medium text-amber-300">
            {missedPlan.missed.length === 1 ? "You missed a planned session." : `You missed ${missedPlan.missed.length} planned sessions in the last two weeks.`}
          </p>
          <p className="mt-1 text-zinc-400">Don&apos;t cram them in. Swole keeps the important recent ones and drops the rest.</p>
          <ul className="mt-3 space-y-1 text-zinc-300">
            {missedPlan.moves.map((m) => (
              <li key={m.id}>
                <span className="text-emerald-400">Move</span> {m.title} ({formatDay(m.from, { weekday: true })}) to {formatDay(m.to, { weekday: true })}
              </li>
            ))}
            {missedPlan.skips.map((x) => (
              <li key={x.id} className="text-zinc-500">
                Skip {x.title} ({formatDay(x.workout_date, { weekday: true })})
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={adaptMissed}>
              <input type="hidden" name="mode" value="adapt" />
              <button type="submit" className="rounded-xl bg-amber-400 px-3 py-2 font-medium text-ink active:bg-amber-300">
                {missedPlan.moves.length ? "Apply this" : "Skip missed sessions"}
              </button>
            </form>
            {missedPlan.moves.length > 0 && (
              <form action={adaptMissed}>
                <input type="hidden" name="mode" value="skip" />
                <button type="submit" className="rounded-xl border border-zinc-700 px-3 py-2 text-zinc-200 active:bg-zinc-800">
                  Skip them all
                </button>
              </form>
            )}
            {realign && (
              <form action={realignPlan}>
                <input type="hidden" name="id" value={realign[0]} />
                <input type="hidden" name="mode" value="rebuild" />
                <button type="submit" className="rounded-xl border border-zinc-700 px-3 py-2 text-zinc-200 active:bg-zinc-800">
                  Rebuild to race date
                </button>
              </form>
            )}
          </div>
          {realign && <p className="mt-2 text-xs text-zinc-500">Rebuilding keeps everything you completed and re-plans back from race day.</p>}
        </section>
      )}

    </div>
  );
}

/** 4. Race plan: one card per upcoming race, then the next seven days of its sessions. */
export async function RaceSection({ today, anchor }: { today: string; anchor: string }) {
  const { supabase } = await requireUser();
  const { data: races } = await supabase.from("races").select("*").gte("race_date", today).order("race_date").limit(5).returns<Race[]>();
  const list = races ?? [];
  const { data: rows } = list.length
    ? await supabase
        .from("workouts")
        .select("id,race_id,title,sport,status,workout_date,created_at,structure,planned_duration_min,planned_distance_km,distance_unit")
        .in("race_id", list.map((r) => r.id))
        .eq("generated", true)
        .returns<Workout[]>()
    : { data: [] as Workout[] };
  const plan = rows ?? [];
  return (
    <Section title="Race plan">
      <div className="space-y-3">
        <PlanPrompts today={today} anchor={anchor} />
        {list.length === 0 && (
          <Link href="/races" className="flex items-center justify-between rounded-2xl bg-zinc-900 p-5">
            <span className="text-[17px] font-semibold">No race planned. Add one</span>
            <ChevronRight size={18} strokeWidth={2} className="text-zinc-500" aria-hidden="true" />
          </Link>
        )}
        {list.map((race) => {
          const mine = plan.filter((w) => w.race_id === race.id);
          const phase = phaseInfo(race.race_type, race.race_date, today, planStartFrom(mine.map((w) => ({ workout_date: w.workout_date, created_at: w.created_at }))));
          const toDate = mine.filter((w) => w.workout_date <= today && w.status !== "skipped");
          const { done, planned } = planCounts(toDate);
          const pct = planned ? Math.round((done / planned) * 100) : 0;
          const next = mine
            .filter((w) => w.workout_date >= today && w.workout_date <= addDays(today, 6) && (w.status === "planned" || w.status === "in_progress"))
            .sort((a, b) => (a.workout_date < b.workout_date ? -1 : 1));
          const days = diffDays(today, race.race_date);
          return (
            <Link key={race.id} href={`/races/${race.id}/plan`} className="block rounded-2xl bg-zinc-900 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[17px] font-semibold">{race.name}</p>
                  <p className="text-sm text-zinc-400">
                    {raceLabel(race.race_type)} &middot; {formatDay(race.race_date, { weekday: false, year: true })}
                  </p>
                </div>
                <p className="num shrink-0 text-right leading-none">
                  <span className="display text-[34px] font-bold text-train">{days}</span>
                  <span className="ml-1 text-sm font-semibold text-zinc-400">days</span>
                </p>
              </div>
              {phase ? (
                <p className="mt-3 text-sm text-zinc-300">
                  <span className="font-semibold text-train">{phase.raceWeek ? "Race week" : phase.label}</span> &middot; Week {phase.week} of {phase.totalWeeks}
                </p>
              ) : (
                <p className="mt-3 text-sm text-zinc-400">No plan built yet</p>
              )}
              {phase && (
                <div className="mt-3">
                  <div className="h-1.5 overflow-hidden rounded-full bg-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Plan completion">
                    <div className="h-full rounded-full bg-train" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {done} of {planned} sessions to date
                  </p>
                </div>
              )}
              {next.length > 0 && (
                <ul className="mt-4 divide-y divide-zinc-800 border-t border-zinc-800 text-[15px]">
                  {next.map((w) => (
                    <li key={w.id} className="flex items-baseline gap-3 py-2">
                      <span className="w-10 shrink-0 text-zinc-500">{weekdayShort(w.workout_date)}</span>
                      <span className="min-w-0 flex-1 truncate">{w.title}</span>
                      <span className="num shrink-0 text-zinc-400">{keyMetric(w)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Link>
          );
        })}
      </div>
    </Section>
  );
}

/** 5. Library: reference material, quieter than everything above. */
export async function LibrarySection({ today, anchor }: { today: string; anchor: string }) {
  const { supabase } = await requireUser();
  const { history, weekStart, weekEnd } = await loadHistory(today, anchor);
  const garmin = await loadGarminStatus(supabase);
  const tz = await getTimeZone();
  const { data: recent } = await supabase
    .from("workouts")
    .select("id,title,sport,workout_date,actual_duration_min,planned_duration_min")
    .eq("status", "completed")
    .order("workout_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5)
    .returns<Pick<Workout, "id" | "title" | "sport" | "workout_date" | "actual_duration_min" | "planned_duration_min">[]>();
  const workouts = history.filter((w) => w.workout_date >= weekStart && w.workout_date <= weekEnd);
  const warnings = stackingWarnings(history.filter((w) => w.workout_date >= addDays(weekStart, -1) && w.workout_date <= addDays(weekEnd, 1))).filter(
    (x) => x.date >= weekStart && x.date <= weekEnd,
  );
  const summary = weekSummary(workouts);
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return (
    <Section title="Library" quiet>
      <div className="text-sm">
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-zinc-400">
          <Link href="/workouts/quick">Templates</Link>
          <Link href="/workouts/new">Add workout</Link>
          <Link href="/workouts/calendar">Month</Link>
          <Link href="/workouts/history">History</Link>
        </div>

        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-zinc-500">Recent workouts</h3>
        {(recent ?? []).length === 0 ? (
          <p className="mt-2 text-zinc-500">Nothing finished yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-zinc-800">
            {(recent ?? []).map((w) => (
              <li key={w.id}>
                <Link href={`/workouts/${w.id}`} className="flex items-baseline gap-3 py-2 text-zinc-300">
                  <span className="min-w-0 flex-1 truncate">{w.title}</span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {SPORT_LABEL[w.sport]} &middot; {formatDay(w.workout_date, { weekday: false })}
                    {(w.actual_duration_min ?? w.planned_duration_min) ? ` · ${w.actual_duration_min ?? w.planned_duration_min} min` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-zinc-500">This week</h3>
        <div className="mt-1 flex items-center justify-between text-sm">
          <Link href={`/workouts?d=${addDays(weekStart, -7)}`} className="py-1 pr-2 text-zinc-400">
            &larr; Prev
          </Link>
          <Link href="/workouts" className="text-zinc-300">
            {formatDay(weekStart, { weekday: false })} - {formatDay(weekEnd, { weekday: false })}
          </Link>
          <Link href={`/workouts?d=${addDays(weekStart, 7)}`} className="py-1 pl-2 text-zinc-400">
            Next &rarr;
          </Link>
        </div>
      {warnings.map((w, i) => (
        <p key={i} className="mt-3 rounded-xl border border-amber-900 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">
          {w.message}
        </p>
      ))}

      {summary.plannedMin > 0 && (
        <section className="mt-4 rounded-2xl bg-zinc-900 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm text-zinc-400">Week volume</h2>
            <p className="text-sm tabular-nums">
              <span className="font-semibold text-emerald-400">{summary.compliance}%</span>{" "}
              <span className="text-zinc-500">
                {hm(summary.doneMin)} of {hm(summary.plannedMin)}
              </span>
            </p>
          </div>
          <ul className="mt-3 space-y-2">
            {summary.bySport.map((t) => (
              <li key={t.sport} className="text-sm">
                <div className="flex justify-between">
                  <span>{SPORT_LABEL[t.sport]}</span>
                  <span className="tabular-nums text-zinc-400">
                    {hm(t.doneMin)} / {hm(t.plannedMin)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                  <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, t.plannedMin ? (t.doneMin / t.plannedMin) * 100 : 0)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <WeekBoard
        key={workouts.map((w) => `${w.id}${w.workout_date}${w.status}`).join()}
        days={days}
        today={today}
        workouts={workouts.map((w) => ({ id: w.id, date: w.workout_date, title: w.title, sport: w.sport, status: w.status, minutes: displayMinutes(w) }))}
      />

        <div className="mt-4">
          <GarminSyncCard connected={garmin.connected} last={garmin.last} tz={tz} from="/workouts" />
        </div>
      </div>
    </Section>
  );
}
