import { ChevronRight } from "lucide-react";
import { betaCoachOn } from "@/lib/beta";
import Link from "next/link";
import { weekdayIndex } from "@/lib/dates";
import { requireUser } from "@/lib/auth";
import { closeStaleWorkouts } from "@/lib/auto-finish";
import { addDays } from "@/lib/dates";
import { dateInTimeZone, getTimeZone, getToday } from "@/lib/today";
import { dueReminders, hourIn } from "@/lib/reminders";
import { computeReadiness, mergeCheckins } from "@/lib/readiness";
import { loadDeload } from "@/lib/progression-data";
import { loadNutritionDays } from "@/lib/nutrition-data";
import { newestScanFirst } from "@/lib/scan-order";
import { loggingStreak } from "@/lib/food-stats";
import { getProactive } from "../coach/proactive-actions";
import { DeloadNotice } from "@/components/deload-notice";
import { fuelForDay } from "@/lib/fuel";
import { classify } from "@/lib/intensity";
import { swapHardSession } from "../workouts/actions";
import type { Act } from "@/lib/garmin-summary";
import { GarminOverview } from "@/components/garmin-overview";
import { AppHeader } from "@/components/app-header";
import { TodayOverview } from "@/components/today-overview";
import { greeting } from "@/lib/swole-voice";
import { RightNowCard } from "@/components/right-now-card";
import { loadRightNow } from "@/lib/right-now-data";
import { FuelCard, Highlights, TrainCard } from "@/components/summary-cards";
import { ScoreCard } from "@/components/profile-insights";
import { computeInsights } from "@/lib/insights";
import { loadSeasonPhase } from "@/lib/race-phase";
import { GarminSyncCard } from "@/components/garmin-sync-card";
import { loadGarminStatus } from "@/lib/garmin-status";
import { saveGuestAccount } from "./guest-actions";
import { targetsFor } from "@/lib/targets";
import { fuelGuidance } from "@/lib/fuel-guidance";
import type {
  BodyScan,
  DailyHealth,
  Profile,
  RecoveryCheckin,
  Race,
  Workout,
} from "@/lib/types";

export default async function DashboardPage() {
  const { supabase, userId, isGuest } = await requireUser();
  // A workout left open for three hours is saved as it stands before anything reads it.
  await closeStaleWorkouts(supabase, userId);
  const betaCoach = await betaCoachOn(supabase, userId);
  const today = await getToday();

  const [
    scansRes,
    workoutsRes,
    nutritionRes,
    profileRes,
    racesRes,
    healthRes,
    checkinRes,
  ] = await Promise.all([
    newestScanFirst(supabase.from("body_scans").select("*"))
      .limit(2)
      .returns<BodyScan[]>(),
    supabase
      .from("workouts")
      .select("*")
      .gte("workout_date", addDays(today, -27))
      .lte("workout_date", addDays(today, 1))
      .returns<Workout[]>(),
    loadNutritionDays(supabase, addDays(today, -13)),
    supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle<Profile>(),
    supabase
      .from("races")
      .select("*")
      .gte("race_date", today)
      .order("race_date")
      .limit(1)
      .returns<Race[]>(),
    supabase
      .from("daily_health")
      .select("*")
      .order("day", { ascending: false })
      .limit(14)
      .returns<DailyHealth[]>(),
    supabase
      .from("recovery_checkins")
      .select("day,sleep_hours,soreness,energy")
      .order("day", { ascending: false })
      .limit(14)
      .returns<RecoveryCheckin[]>(),
  ]);
  const scans = scansRes.data ?? [];
  const [latest] = scans;
  const workouts = workoutsRes.data ?? [];
  const nextRace = racesRes.data?.[0] ?? null;
  const todays = workouts.filter((w) => w.workout_date === today);
  const tomorrow = workouts.filter(
    (w) => w.workout_date === addDays(today, 1) && w.status !== "skipped",
  );
  const health = mergeCheckins(healthRes.data ?? [], checkinRes.data ?? []);
  const readiness = computeReadiness(health);
  // Everything below is independent of each other, so it runs together instead of one round trip after another.
  const [deloadCheck, finishedRes, garmin, tz, actRes, proactive, seasonPhase, rightNow] =
    await Promise.all([
      loadDeload(supabase, today, health),
      supabase
        .from("day_finishes")
        .select("day")
        .gte("day", addDays(today, -400))
        .returns<{ day: string }[]>(),
      loadGarminStatus(supabase),
      getTimeZone(),
      supabase
        .from("activities")
        .select("id,sport,title,started_at,duration_sec,distance_m,avg_hr")
        .gte("started_at", `${addDays(today, -8)}T00:00:00Z`)
        .order("started_at", { ascending: false })
        .returns<Act[]>(),
      getProactive(),
      nextRace ? loadSeasonPhase(supabase, today) : Promise.resolve(null),
      getTimeZone().then((z) => loadRightNow(supabase, userId, today, z)).catch(() => null),
    ]);
  const insights = computeInsights({
    today,
    scans,
    workouts,
    nutrition: nutritionRes,
    health,
    profile: profileRes.data ?? null,
    nextRace,
    phaseText: seasonPhase?.text ?? null,
  });
  const streak = loggingStreak(
    (finishedRes.data ?? []).map((r) => r.day),
    today,
  );
  const actRows = actRes.data;
  // Seven local days ending today.
  const weekStart = addDays(today, -6);
  const weekActs = (actRows ?? []).filter(
    (a) => dateInTimeZone(tz, new Date(a.started_at)) >= weekStart,
  );
  const todayFuel = nutritionRes.find((d) => d.day === today) ?? null;
  // The Today card already lists planned sessions, so only the nudges it doesn't cover are shown here.
  const reminders = dueReminders({
    today,
    hour: hourIn(tz),
    todays,
    caloriesToday: todayFuel?.calories ?? 0,
    lastScanDay: scans[0]?.scanned_at?.slice(0, 10) ?? null,
  }).filter((r) => !r.key.startsWith("today-") && r.key !== "scan");
  const fuelTargets = targetsFor(today, workouts, profileRes.data ?? null);
  const weightKg = latest?.weight_lb ? latest.weight_lb * 0.45359237 : null;
  const dayFuel = fuelForDay(
    today,
    workouts,
    weightKg,
    nextRace?.race_date ?? null,
    nextRace?.race_type ?? null,
  );
  const fuelText = fuelGuidance(
    fuelTargets,
    todayFuel
      ? {
          calories: todayFuel.calories ?? 0,
          protein: todayFuel.protein_g ?? 0,
          carbs: todayFuel.carbs_g ?? 0,
        }
      : null,
    dayFuel,
  );
  const hardToday =
    todays.find(
      (w) => w.status === "planned" && classify(w).level === "hard",
    ) ?? null;
  const swapNeeded =
    readiness && readiness.status !== "green" && hardToday ? hardToday : null;

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <AppHeader />

      <h1 className="mt-6 text-[34px] font-bold leading-tight">Summary</h1>
      <p className="mt-1 text-[17px] text-zinc-400">{greeting(today)}</p>
      {rightNow?.header && <p className="num mt-1 text-sm font-semibold text-zinc-300">{rightNow.header}</p>}
      {rightNow && <RightNowCard card={rightNow.card} />}
      {weekdayIndex(today) <= 2 && (
        <Link href="/review" className="mt-3 block text-sm text-emerald-400">
          Last week&apos;s review
        </Link>
      )}
      <ScoreCard insights={insights} garmin={garmin} tz={tz} compact />
      <div className="mt-4 space-y-4">
        <TrainCard today={today} workouts={workouts} />
        <FuelCard
          today={today}
          nutrition={nutritionRes}
          target={fuelTargets.calories ?? null}
        />
      </div>
      <Highlights bullets={insights.bullets} today={today} />

      <TodayOverview
        today={today}
        todays={todays}
        tomorrow={tomorrow}
        food={{
          calories: Math.round(todayFuel?.calories ?? 0),
          protein: Math.round(todayFuel?.protein_g ?? 0),
          carbs: Math.round(todayFuel?.carbs_g ?? 0),
          fat: Math.round(todayFuel?.fat_g ?? 0),
          targets: fuelTargets,
          label: dayFuel.label,
          note: dayFuel.note ?? null,
          lines: fuelText.lines,
          streak: streak.current,
          streakDone: streak.todayDone,
        }}
      />

      {betaCoach && proactive && (
        <Link
          href="/coach"
          className="mt-4 flex items-center justify-between rounded-2xl bg-zinc-900 px-5 py-4 active:opacity-80"
        >
          <span>
            <span className="block font-medium">Your Swole Mate has a note for you</span>
            <span className="block text-xs text-zinc-400">
              {proactive.reply.text}
            </span>
          </span>
          <ChevronRight
            aria-hidden="true"
            size={18}
            strokeWidth={1.75}
            className="shrink-0 text-zinc-500"
          />
        </Link>
      )}

      {isGuest && (
        <section className="mt-4 rounded-2xl bg-zinc-900 p-5">
          <p className="text-[17px] font-semibold">
            Browsing as a guest. Your swole won&apos;t save.
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Everything works, but nothing is kept. Guest data is deleted when
            you tap Leave guest session, or automatically 24 hours after you
            start, whichever comes first. Add an email below to keep it.
          </p>
          <form action={saveGuestAccount} className="mt-3 flex gap-2">
            <input
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              aria-label="Email address"
              placeholder="you@example.com"
              className="min-w-0 flex-1 rounded-xl bg-zinc-700 px-3 py-2.5 text-base outline-none placeholder:text-zinc-500"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-emerald-500 px-4 py-2.5 font-medium text-ink active:bg-emerald-400"
            >
              Save
            </button>
          </form>
        </section>
      )}

      <DeloadNotice check={deloadCheck} />

      {swapNeeded && readiness && (
        <section className="mt-6 rounded-2xl bg-zinc-900 p-5 text-sm">
          <p className="font-semibold">
            {readiness.status === "red"
              ? "You're under-recovered"
              : "Recovery is mixed"}
            , and today is a hard session.
          </p>
          <p className="mt-1 text-zinc-300">
            &quot;{swapNeeded.title}&quot; can move to the next day without a
            hard session.
          </p>
          <form action={swapHardSession} className="mt-3">
            <input type="hidden" name="id" value={swapNeeded.id} />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-ink active:opacity-80"
            >
              Move it
            </button>
          </form>
        </section>
      )}

      {reminders.length > 0 && (
        <section className="mt-6 space-y-2" aria-label="Reminders">
          {reminders.map((r) => (
            <Link
              key={r.key}
              href={r.href}
              className="flex items-center justify-between gap-3 rounded-2xl bg-zinc-900 px-5 py-4 text-sm"
            >
              <span className="text-zinc-200">{r.text}</span>
              <span className="shrink-0 font-medium text-link">
                {r.action}{" "}
                <ChevronRight
                  aria-hidden="true"
                  size={16}
                  strokeWidth={1.75}
                  className="inline"
                />
              </span>
            </Link>
          ))}
        </section>
      )}

      {garmin.connected ? (
        <GarminOverview
          activities={weekActs}
          health={healthRes.data ?? []}
          today={today}
          tz={tz}
          units={profileRes.data?.unit_system ?? "imperial"}
          sync={
            <GarminSyncCard
              connected={garmin.connected}
              last={garmin.last}
              tz={tz}
              from="/dashboard"
            />
          }
        />
      ) : (
        <GarminSyncCard
          connected={false}
          last={garmin.last}
          tz={tz}
          from="/dashboard"
        />
      )}
    </main>
  );
}
