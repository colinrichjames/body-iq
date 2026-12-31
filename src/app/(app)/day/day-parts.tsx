import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, btnPrimary, card, field } from "@/components/ui";
import { addDays, formatDay } from "@/lib/dates";
import { MODE_LABEL, MODE_SHORT, WORK_MODES, timeLabel, toMin, type Suggestion, type WorkDay } from "@/lib/day-plan";
import { createShare } from "./share/actions";
import { ShareOptionFields } from "./share/options";
import { applySuggestion, dismissSuggestion, setWorkDay } from "./actions";

export const small = "rounded-lg bg-zinc-700 px-3 py-1.5 text-sm font-semibold text-zinc-100 active:opacity-80";
export const chip = (on: boolean) => `rounded-full px-3 py-1.5 text-sm font-semibold ${on ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800 text-zinc-300"}`;

export function dayHref(view: "today" | "week", d?: string) {
  const u = new URLSearchParams();
  if (view === "week") u.set("view", "week");
  if (d) u.set("d", d);
  const q = u.toString();
  return `/day${q ? `?${q}` : ""}`;
}

/** Today and Week as two equal choices, with previous and next. */
export function ViewHeader({ view, date, title, subtitle, prev, next }: { view: "today" | "week"; date: string; title: string; subtitle?: string; prev: string; next: string }) {
  return (
    <>
      <div className="flex items-center justify-between">
        <Link href="/workouts" className="inline-flex items-center gap-1 text-sm text-zinc-400">
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Train
        </Link>
        <Link href="/day/work" className="text-sm text-link">Default week</Link>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <h1 className="display text-[34px] font-bold leading-none">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-1">
          <Link href={dayHref(view, prev)} aria-label={view === "week" ? "Previous week" : "Previous day"} className="p-2 text-zinc-300"><ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" /></Link>
          <Link href={dayHref(view, next)} aria-label={view === "week" ? "Next week" : "Next day"} className="p-2 text-zinc-300"><ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" /></Link>
        </div>
      </div>
      <nav aria-label="View" className="mt-4 flex gap-2">
        <Link href={dayHref("today", date)} aria-current={view === "today" ? "page" : undefined} className={chip(view === "today")}>Today</Link>
        <Link href={dayHref("week", date)} aria-current={view === "week" ? "page" : undefined} className={chip(view === "week")}>Week</Link>
      </nav>
    </>
  );
}

export function workSummary(w: WorkDay | null): string {
  if (!w) return "Not set";
  if (w.mode === "off") return "Off";
  const hours = w.start && w.end ? `${timeLabel(toMin(w.start))} to ${timeLabel(toMin(w.end))}` : "";
  return `${MODE_LABEL[w.mode]}${hours ? ` · ${hours}` : ""}${w.commute ? ` · ${w.commute} min commute` : ""}`;
}

export function ModeBadge({ w }: { w: WorkDay | null }) {
  return <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-semibold text-zinc-300">{w ? MODE_SHORT[w.mode] : "Work not set"}</span>;
}

/** Form fields for one work day. `key` prefixes the field names (the weekly editor has seven of these). */
export function WorkFields({ w, prefix = "", allowNone = false }: { w: WorkDay | null; prefix?: string; allowNone?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="col-span-2 block">
        <span className="mb-1 block text-xs text-zinc-400">Where</span>
        <select name={`${prefix}mode`} defaultValue={w?.mode ?? (allowNone ? "none" : "wfh")} className={field}>
          {allowNone && <option value="none">Not set</option>}
          {WORK_MODES.map((m) => (
            <option key={m} value={m}>{MODE_LABEL[m]}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-zinc-400">Work starts</span>
        <input type="time" name={`${prefix}start`} defaultValue={w?.start ?? "09:00"} className={field} />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-zinc-400">Work ends</span>
        <input type="time" name={`${prefix}end`} defaultValue={w?.end ?? "17:30"} className={field} />
      </label>
      <label className="col-span-2 block">
        <span className="mb-1 block text-xs text-zinc-400">Commute each way (min, office days)</span>
        <input type="number" inputMode="numeric" min={0} max={240} name={`${prefix}commute`} defaultValue={w?.commute ?? 0} className={field} />
      </label>
    </div>
  );
}

/** Change where you work on one date. "Use default" removes the date's own setting. */
export function DayWorkEditor({ day, w, source, back }: { day: string; w: WorkDay | null; source: "day" | "default" | "none"; back: string }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm text-link">Change for {formatDay(day)}</summary>
      <form action={setWorkDay} className="mt-3 space-y-3">
        <input type="hidden" name="day" value={day} />
        <input type="hidden" name="back" value={back} />
        <WorkFields w={w} />
        <SubmitButton pendingText="Saving..." className={`${btnPrimary} w-full`}>Save for this day</SubmitButton>
        {source === "day" && (
          <button name="reset" value="1" className={`${btnGhost} w-full`}>Use my default for this weekday</button>
        )}
      </form>
    </details>
  );
}

/** "Move X to Thu (WFH)?" with Apply and Dismiss. Nothing moves until Apply. */
export function Suggestions({ items, back }: { items: Suggestion[]; back: string }) {
  if (!items.length) return null;
  return (
    <section aria-label="Suggestions" className="mt-5 space-y-2">
      {items.map((s) => (
        <div key={s.key} className="rounded-2xl bg-zinc-900 p-4">
          <p className="font-semibold">{s.text}</p>
          <p className="mt-0.5 text-sm text-zinc-400">{s.reason}</p>
          <div className="mt-3 flex gap-2">
            <form action={applySuggestion}>
              <input type="hidden" name="id" value={s.workoutId} />
              <input type="hidden" name="date" value={s.toDate} />
              <input type="hidden" name="back" value={back} />
              <button className={`${btnPrimary} px-4 py-1.5 text-sm`}>Apply</button>
            </form>
            <form action={dismissSuggestion}>
              <input type="hidden" name="key" value={s.key} />
              <input type="hidden" name="back" value={back} />
              <button className={small}>Dismiss</button>
            </form>
          </div>
        </div>
      ))}
    </section>
  );
}

export { addDays };

/** Make a link for this day or week. Every privacy switch starts off. */
export function SharePanel({ kind, anchor }: { kind: "day" | "week"; anchor: string }) {
  return (
    <section className="mt-8" aria-label="Share">
      <details className={card}>
        <summary className="cursor-pointer font-semibold">Share this {kind}</summary>
        <form action={createShare} className="mt-3 space-y-3">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="day" value={anchor} />
          <ShareOptionFields />
          <SubmitButton pendingText="Making link..." className={`${btnPrimary} w-full`}>Make a link</SubmitButton>
        </form>
      </details>
      <Link href="/day/share" className="mt-3 inline-block text-sm text-link">Shared links</Link>
    </section>
  );
}
