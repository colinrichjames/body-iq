import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { SeasonTimeline } from "@/components/season-timeline";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, btnPrimary, card } from "@/components/ui";
import { raceLabel } from "@/lib/plan";
import { raceRole } from "@/lib/season";
import { diffSeason, loadSeasonContext, proposeSeason } from "@/lib/season-data";
import { getToday } from "@/lib/today";
import { cancelSeason, confirmSeason } from "../actions";

const n = (v: number, one: string, many = `${one}s`) => `${v} ${v === 1 ? one : many}`;

/** Shows what regenerating the season plan would change. Nothing is saved until the user confirms. */
export default async function SeasonPreview({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const { why } = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const ctx = await loadSeasonContext(supabase, userId, today);
  const plan = proposeSeason(ctx);
  const diff = diffSeason(ctx, plan);
  const upcoming = ctx.races.filter((r) => r.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = !ctx.active;

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/workouts" className="text-sm text-zinc-400">&larr; Train</Link>
      <h1 className="mt-3 text-[28px] font-bold leading-tight">{first ? "Build your season plan" : "Review plan changes"}</h1>
      <p className="mt-1 text-zinc-400">
        {first
          ? "Swole now builds one plan around all your races instead of one plan per race. Here is what it would replace. Nothing changes until you confirm."
          : why === "prefs"
            ? "Your plan preferences changed. Here is what that does to your plan. Nothing changes until you confirm."
            : "Your races changed. Here is what that does to your plan. Nothing changes until you confirm."}
      </p>

      <section className={`${card} mt-5`} aria-label="Changes">
        {diff.noChange ? (
          <p className="text-[17px] font-semibold">Your plan already matches. Nothing to change.</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                ["Added", diff.added],
                ["Moved", diff.moved],
                ["Removed", diff.removed],
              ].map(([label, v]) => (
                <div key={label as string}>
                  <p className="num display text-[34px] font-bold leading-none">{v}</p>
                  <p className="mt-1 text-xs text-zinc-400">{label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              {n(diff.unchanged, "session")} stay as they are. Completed sessions, your own workouts and past days are never touched.
              {diff.duplicateDaysBefore > 0 && ` ${n(diff.duplicateDaysBefore, "day")} that had more than one planned session ${diff.duplicateDaysBefore === 1 ? "is" : "are"} cleaned up.`}
            </p>
          </>
        )}
      </section>

      {diff.notes.length > 0 && (
        <section className={`${card} mt-4`} aria-label="Template notes">
          <h2 className="text-[17px] font-semibold">About your weekly template</h2>
          <ul className="mt-2 space-y-2 text-sm text-zinc-300">
            {diff.notes.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <Link href="/settings/plan/template" className="mt-3 inline-block text-sm text-emerald-400">
            Edit your template
          </Link>
        </section>
      )}

      <section className={`${card} mt-4`} aria-label="Phase timeline">
        <h2 className="text-[17px] font-semibold">Phase timeline</h2>
        <p className="mt-2 text-xs uppercase tracking-wider text-zinc-500">Before</p>
        <p className="text-sm text-zinc-300">{diff.beforeText}</p>
        <p className="mt-3 text-xs uppercase tracking-wider text-zinc-500">After</p>
        <p className="text-sm text-zinc-300">{diff.afterText}</p>
        {plan.weeks.length > 0 && (
          <div className="mt-2">
            <SeasonTimeline weeks={plan.weeks} races={upcoming} today={today} />
          </div>
        )}
      </section>

      {upcoming.length > 0 && (
        <section className={`${card} mt-4`} aria-label="Races">
          <h2 className="text-[17px] font-semibold">Your races</h2>
          <ul className="mt-2 divide-y divide-zinc-800 text-[15px]">
            {upcoming.map((r) => {
              const role = raceRole(r);
              return (
                <li key={r.id} className="py-2.5">
                  <p className="font-medium">{r.name} <span className="text-sm font-normal text-zinc-500">{raceLabel(r.type)} · {formatDay(r.date, { weekday: false, year: true })}</span></p>
                  <p className="text-sm text-zinc-400">{role.label}: {role.taper}.</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {diff.dropped.length > 0 && (
        <details className={`${card} mt-4`}>
          <summary className="cursor-pointer text-[17px] font-semibold">Removed sessions ({diff.dropped.length})</summary>
          <ul className="mt-2 space-y-1 text-sm text-zinc-300">
            {diff.dropped.slice(0, 30).map((s, i) => (
              <li key={i}><span className="text-zinc-500">{formatDay(s.date)}</span> {s.title}</li>
            ))}
            {diff.dropped.length > 30 && <li className="text-zinc-500">and {diff.dropped.length - 30} more</li>}
          </ul>
          <p className="mt-2 text-xs text-zinc-500">Undo puts them back right after you confirm.</p>
        </details>
      )}

      <div className="mt-6 flex gap-3">
        <form action={confirmSeason} className="flex-1">
          <SubmitButton className={`${btnPrimary} w-full`} pendingText="Applying...">{diff.noChange ? "Save as current" : "Apply changes"}</SubmitButton>
        </form>
        <form action={cancelSeason}>
          <input type="hidden" name="why" value={why ?? ""} />
          <button type="submit" className={btnGhost}>Cancel</button>
        </form>
      </div>
    </main>
  );
}
