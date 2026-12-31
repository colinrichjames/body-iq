import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { closeStaleWorkouts } from "@/lib/auto-finish";
import { InProgressBanner } from "@/components/in-progress-banner";
import { StartWorkoutSheet } from "@/components/start-workout-sheet";
import { isIsoDate } from "@/lib/dates";
import { getToday } from "@/lib/today";
import type { Workout } from "@/lib/types";
import { SeasonSection } from "./season-card";
import { WeatherSection } from "./weather-section";
import { GlanceSection, LibrarySection, TodaySessions } from "./train-sections";

const Skeleton = ({ h }: { h: string }) => <div className={`mt-8 animate-pulse rounded-2xl bg-zinc-900 ${h}`} aria-hidden="true" />;

/**
 * Train: action first. The banner, today's sessions and the Start buttons need only two small queries and render
 * immediately; the stats, race plan and library stream in behind them.
 */
export default async function WorkoutsPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const { supabase, userId } = await requireUser();
  await closeStaleWorkouts(supabase, userId);
  const today = await getToday();
  const anchor = d && isIsoDate(d) ? d : today;

  const [todayRes, activeRes] = await Promise.all([
    supabase.from("workouts").select("*").eq("workout_date", today).neq("status", "skipped").order("created_at").returns<Workout[]>(),
    supabase.from("workouts").select("id,title,progress").eq("status", "in_progress").order("workout_date", { ascending: false }).limit(1).returns<Pick<Workout, "id" | "title" | "progress">[]>(),
  ]);
  const active = activeRes.data?.[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <h1 className="text-[34px] font-bold leading-tight">Train</h1>

      <div className="mt-4">
        <InProgressBanner server={active ? { id: active.id, title: active.title, savedElapsedMs: active.progress?.elapsedMs ?? 0 } : null} />
      </div>

      <section aria-label="Today's training" className="mt-6">
        <h2 className="text-[22px] font-bold">Today</h2>
        <div className="mt-3">
          <TodaySessions todays={todayRes.data ?? []} />
        </div>
        <StartWorkoutSheet />
        <div className="mt-3 flex gap-5 text-sm">
          <Link href="/day" className="text-link">Plan the day</Link>
          <Link href="/day?view=week" className="text-link">Plan the week</Link>
        </div>
      </section>

      <Suspense fallback={null}>
        <WeatherSection today={today} />
      </Suspense>
      <Suspense fallback={<Skeleton h="h-28" />}>
        <GlanceSection today={today} />
      </Suspense>
      <Suspense fallback={<Skeleton h="h-48" />}>
        <SeasonSection today={today} anchor={anchor} />
      </Suspense>
      <Suspense fallback={null}>
        <LibrarySection today={today} anchor={anchor} />
      </Suspense>
    </main>
  );
}
