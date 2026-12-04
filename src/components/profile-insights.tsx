import Link from "next/link";
import { formatSynced } from "@/lib/garmin-import";
import { diffDays, formatDay } from "@/lib/dates";
import { presentScore, SCORE_NAME, type computeInsights } from "@/lib/insights";
import { raceLabel } from "@/lib/plan";
import { raceDayCard } from "@/lib/race-day";
import type { phaseInfo } from "@/lib/race-phase";
import type { computeReadiness } from "@/lib/readiness";
import type { loadGarminStatus } from "@/lib/garmin-status";
import type { RecoveryCheckin, Race } from "@/lib/types";
import { CheckinCard } from "./checkin-card";

type Readiness = NonNullable<ReturnType<typeof computeReadiness>>;
type Insights = ReturnType<typeof computeInsights>;
type Garmin = Awaited<ReturnType<typeof loadGarminStatus>>;

/** Today's recovery verdict plus the quick check-in. Lives on the profile tab. */
export function ReadinessCard({ readiness, today, checkin }: { readiness: Readiness | null; today: string; checkin: RecoveryCheckin | null }) {
  return (
    <section className="mt-4 rounded-2xl border border-zinc-800 p-5">
      <h2 className="text-sm text-zinc-400">Readiness</h2>
      {readiness ? (
        <>
          <p className={`mt-2 font-medium ${readiness.status === "green" ? "text-emerald-400" : readiness.status === "amber" ? "text-amber-400" : "text-red-400"}`}>{readiness.headline}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-300">
            {readiness.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">
            Based on {formatDay(readiness.day)}. Rules: sleep, HRV vs 7-day baseline, resting HR, Body Battery, stress.{" "}
            <Link href="/recovery" className="text-emerald-400">
              See the full breakdown
            </Link>
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-zinc-500">No recovery data yet. Add a quick check-in below, or connect a Garmin for sleep, HRV and Body Battery.</p>
      )}
      <div className="mt-4">
        <CheckinCard today={today} existing={checkin} from="/profile" />
      </div>
    </section>
  );
}

export function NextRaceCard({ race, today, phase, weightKg }: { race: Race | null; today: string; phase: ReturnType<typeof phaseInfo> | null; weightKg: number | null }) {
  if (!race) return null;
  const nextRace = race;
  const nextPhase = phase;
  return (
    <Link href="/races" className="mt-4 flex items-center justify-between rounded-2xl border border-zinc-800 p-5">
      <div>
        <p className="text-sm text-zinc-400">Next race</p>
        <p className="mt-1 font-medium">{nextRace.name}</p>
        <p className="text-sm text-zinc-500">
          {raceLabel(nextRace.race_type)}
          {nextPhase ? ` · ${nextPhase.text}` : ""}
        </p>
        {raceDayCard(nextRace, today, weightKg) && <p className="mt-1 text-sm text-emerald-400">Race-day plan ready</p>}
      </div>
      <div className="text-right">
        <p className="text-3xl font-semibold tabular-nums text-emerald-400">{diffDays(today, nextRace.race_date)}</p>
        <p className="text-xs text-zinc-500">days</p>
      </div>
    </Link>
  );
}

/** The Body IQ score: a flat volt ring with the number in display type. No value draws an empty ring. */
export function ScoreRing({ value, size = 112 }: { value: number | null; size?: number }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value)) / 100;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="6" className="stroke-zinc-800" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="6" strokeLinecap="butt" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 50 50)" className="stroke-emerald-500" />
      </svg>
      <p className={`num display absolute inset-0 flex items-center justify-center text-[40px] font-bold leading-none ${value === null ? "text-zinc-600" : ""}`}>{value ?? "--"}</p>
    </div>
  );
}

export function ScoreCard({ insights, garmin, tz }: { insights: Insights; garmin: Garmin; tz: string }) {
  const scoreView = presentScore(insights);
  return (
    <section className="mt-8 border-t border-zinc-800 pt-4" aria-label={SCORE_NAME}>
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{SCORE_NAME}</h2>
        {scoreView.provisional && <span className="rounded-full border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400">Provisional</span>}
      </div>
      <div className="mt-4 flex items-center gap-4">
        <ScoreRing value={scoreView.value} />
        <div className="min-w-0">
          <p className="text-sm text-zinc-400">{scoreView.basis}.</p>
          <p className="mt-1 text-xs text-zinc-500">Recalculated every time you open this page.</p>
          {scoreView.hint && <p className="mt-1 text-xs text-amber-400">{scoreView.hint}</p>}
        </div>
      </div>
      <ul className="mt-4 divide-y divide-zinc-800 border-t border-zinc-800">
        {insights.categories.map((c) => (
          <li key={c.key} className="py-3 text-sm">
            <div className="flex justify-between">
              <span className={c.score === null ? "text-zinc-500" : ""}>{c.label}</span>
              <span className="num font-semibold text-zinc-100">{c.score === null ? "--" : `${c.score} / ${c.max}`}</span>
            </div>
            <p className="text-xs text-zinc-500">{c.note}</p>
            {c.missing && <p className="text-xs text-amber-400">Missing: {c.missing}</p>}
            {c.key === "activity" &&
              (garmin.connected ? (
                <p className="text-xs text-zinc-500">
                  {garmin.last
                    ? `Garmin last synced ${formatSynced(garmin.last.finished_at ?? garmin.last.started_at, tz)}${garmin.last.status === "success" ? "" : ` (${garmin.last.status})`}`
                    : "Garmin connected, not synced yet"}{" "}
                  ·{" "}
                  <Link href="/connect" className="text-emerald-400 underline">
                    Manage
                  </Link>
                </p>
              ) : (
                <Link href="/connect" className="mt-1 inline-block rounded-lg border border-zinc-700 px-3 py-1 text-xs text-zinc-100">
                  Connect Garmin
                </Link>
              ))}
          </li>
        ))}
      </ul>
      <details className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-400">
        <summary className="cursor-pointer text-sm text-emerald-400">How the {SCORE_NAME} works</summary>
        <p className="mt-2">
          Each category earns points up to its maximum (Nutrition 20, Training 25, Recovery 25, Body composition 20, Activity 10). The score is points earned ÷ points possible, over the categories
          that have enough data, as a number from 0 to 100. A category with no data is left out, not counted as zero, so adding data can move the score either way. That is why it shows no number until
          3 of the 5 categories have data and is marked Provisional until all 5 do.
        </p>
        <ul className="mt-2 space-y-2">
          {insights.categories.map((c) => (
            <li key={c.key}>
              <span className="text-zinc-200">
                {c.label} ({c.max}):
              </span>{" "}
              {c.rule}
            </li>
          ))}
        </ul>
      </details>
      {insights.bullets.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 border-t border-zinc-800 pl-5 pt-4 text-sm text-zinc-300">
          {insights.bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ExportLinks() {
  return (
    <p className="mt-6 text-center text-xs text-zinc-600">
      <a href="/export" className="underline">
        Export all my data (JSON)
      </a>
      {" · "}
      <a href="/export?type=workouts" className="underline">
        Workouts
      </a>
      {" · "}
      <a href="/export?type=sets" className="underline">
        Sets
      </a>
      {" · "}
      <a href="/export?type=food" className="underline">
        Food
      </a>
      {" · "}
      <a href="/export?type=activities" className="underline">
        Garmin
      </a>
      {" (CSV)"}
    </p>
  );
}
