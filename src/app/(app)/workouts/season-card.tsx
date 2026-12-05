import { ChevronRight, Flag } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SeasonTimeline } from "@/components/season-timeline";
import { addDays, diffDays, formatDay } from "@/lib/dates";
import { raceLabel } from "@/lib/plan";
import { SEASON_PHASE_LABEL } from "@/lib/season";
import { isStale, loadSeasonContext } from "@/lib/season-data";
import { keyMetric, weekdayShort } from "@/lib/train";
import { PlanPrompts } from "./train-sections";
import type { Workout } from "@/lib/types";

/** 4. Season: one card for the whole plan. The next 7 days come from the same workouts rows as Today. */
export async function SeasonSection({ today, anchor }: { today: string; anchor: string }) {
  const { supabase, userId } = await requireUser();
  const ctx = await loadSeasonContext(supabase, userId, today);
  const upcoming = ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const shell = (children: React.ReactNode) => (
    <section aria-label="Season plan" className="mt-8">
      <h2 className="text-[22px] font-bold">Season</h2>
      <div className="mt-3 space-y-3">
        <PlanPrompts today={today} anchor={anchor} />
        {children}
      </div>
    </section>
  );

  if (upcoming.length === 0) {
    return shell(
      <Link href="/races" className="flex items-center justify-between rounded-2xl bg-zinc-900 p-5">
        <span>
          <span className="block text-[17px] font-semibold">Off-season</span>
          <span className="block text-sm text-zinc-400">No race ahead. Add one and Swole builds your season around it.</span>
        </span>
        <ChevronRight size={18} strokeWidth={2} className="text-zinc-500" aria-hidden="true" />
      </Link>,
    );
  }

  const week = ctx.active?.weeks.find((w) => today >= w.weekStart && today <= w.weekEnd) ?? null;
  const stale = isStale(ctx);
  const banner = stale && (
    <Link href="/season/preview" className="flex items-center justify-between rounded-2xl border border-amber-900 bg-amber-950/30 p-4 text-sm">
      <span>
        <span className="block font-medium text-amber-300">{ctx.active ? "Your plan is out of date." : "Build your season plan."}</span>
        <span className="block text-zinc-400">{ctx.active ? "Your races or preferences changed. Review what would change." : "One plan around all your races. Preview it first."}</span>
      </span>
      <ChevronRight size={18} strokeWidth={2} className="text-zinc-500" aria-hidden="true" />
    </Link>
  );
  if (!ctx.active || !week) return shell(banner);

  const next = upcoming[0];
  const target = ctx.races.find((r) => r.id === week.targetId) ?? next;
  const days = diffDays(today, next.date);
  const { data: rows } = await supabase
    .from("workouts")
    .select("id,title,sport,status,workout_date,planned_duration_min,planned_distance_km,distance_unit,structure")
    .gte("workout_date", today)
    .lte("workout_date", addDays(today, 6))
    .in("status", ["planned", "in_progress"])
    .order("workout_date")
    .order("created_at")
    .returns<Workout[]>();
  const list = rows ?? [];

  return shell(
    <>
      {banner}
      <Link href="/season" className="block rounded-2xl bg-zinc-900 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold">{next.name}</p>
            <p className="text-sm text-zinc-400">
              {raceLabel(next.type)} &middot; {formatDay(next.date, { weekday: false, year: true })}
            </p>
          </div>
          <p className="num shrink-0 text-right leading-none">
            <span className="display text-[34px] font-bold text-train">{days}</span>
            <span className="ml-1 text-sm font-semibold text-zinc-400">{days === 1 ? "day" : "days"}</span>
          </p>
        </div>
        <p className="mt-3 text-sm text-zinc-300">
          <span className="font-semibold text-train">{SEASON_PHASE_LABEL[week.phase]}</span> &middot; Week {week.segWeek} of {week.segTotal}
          {target.id !== next.id ? ` toward ${target.name}` : ""}
        </p>
        <div className="mt-2">
          <SeasonTimeline weeks={ctx.active.weeks} races={upcoming} today={today} />
        </div>
        {list.length > 0 ? (
          <ul className="mt-4 divide-y divide-zinc-800 border-t border-zinc-800 text-[15px]">
            {list.map((w) => (
              <li key={w.id} className="flex items-baseline gap-3 py-2">
                <span className="w-10 shrink-0 text-zinc-500">{weekdayShort(w.workout_date)}</span>
                <span className="min-w-0 flex-1 truncate">{w.title}</span>
                <span className="num shrink-0 text-zinc-400">{keyMetric(w)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 border-t border-zinc-800 pt-3 text-sm text-zinc-400">Nothing planned in the next 7 days.</p>
        )}
        <p className="mt-3 flex items-center gap-1 text-sm text-zinc-400">
          <Flag size={13} strokeWidth={2} aria-hidden="true" /> {upcoming.length} {upcoming.length === 1 ? "race" : "races"} in your season &middot; full plan
        </p>
      </Link>
    </>,
  );
}
