import { Check, ChevronLeft, ChevronRight, Cookie, Flame, Moon, Sun, Sunrise, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { addDays, formatDay } from "@/lib/dates";
import { DIARY_MEALS, fillPct, mealSummary, sundayWeek, type DiaryMeal } from "@/lib/diary";
import { MealCard, type MealCardItem } from "@/components/meal-card";
import { logYesterdayMeal } from "@/app/(app)/nutrition/log/actions";

export type DiaryItem = MealCardItem;
export type FuelTodayProps = {
  day: string;
  today: string;
  /** Days marked finished, ISO dates. */
  finished: string[];
  streak: number;
  targets: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };
  totals: { calories: number; protein: number; carbs: number; fat: number };
  /** What was logged on `day`, by meal (day totals are under "other"). */
  meals: Record<string, DiaryItem[]>;
  /** Food names from the day before, by meal, for "log yesterday's again". */
  yesterday: Record<string, string[]>;
  /** Planned vs today calories, with the editor (rendered under the calorie bar). */
  plannedSlot?: React.ReactNode;
  /** True when no weight is logged for `day`. */
};

const MEAL_ICON: Record<DiaryMeal | "other", LucideIcon> = { breakfast: Sunrise, lunch: Sun, dinner: Moon, snack: Cookie, other: Zap };

const Icon = ({ name }: { name: DiaryMeal | "other" }) => {
  const I = MEAL_ICON[name];
  return <I size={20} strokeWidth={1.75} aria-hidden="true" />;
};

function Bar({ value, target, color, label }: { value: number; target: number | null; color: string; label: string }) {
  const over = target !== null && target > 0 && value > target;
  return (
    <div className="h-1.5 overflow-hidden bg-zinc-800" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target ?? 0} aria-valuenow={Math.round(value)}>
      <div className={`h-full ${over ? "bg-amber-400" : color}`} style={{ width: `${fillPct(value, target)}%` }} />
    </div>
  );
}

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/** The Fuel tab's top half: week strip, calories, macros and the four meals, in the style of a food diary. */
export function FuelToday({ day, today, finished, streak, targets, totals, meals, yesterday, plannedSlot }: FuelTodayProps) {
  const week = sundayWeek(day);
  const done = new Set(finished);
  const left = targets.calories !== null ? Math.round(targets.calories - totals.calories) : null;
  const title = day === today ? "Today" : day === addDays(today, -1) ? "Yesterday" : day === addDays(today, 1) ? "Tomorrow" : formatDay(day);
  const logHref = (meal?: string) => {
    const q = [day !== today ? `d=${day}` : null, meal ? `meal=${meal}` : null].filter(Boolean).join("&");
    return `/nutrition/add${q ? `?${q}` : ""}`;
  };

  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="display text-[32px] font-bold leading-none">{title}</h1>
          {title !== formatDay(day) && <p className="text-sm text-zinc-500">{formatDay(day)}</p>}
        </div>
        <Link href="/nutrition/log" className="pb-1 text-sm text-emerald-400">
          Food diary
        </Link>
      </div>

      <section className="mt-5" aria-label="This week">
        <div className="flex items-center justify-between text-xs text-zinc-500">
          <Link href={`/nutrition?d=${addDays(day, -7)}`} className="px-2 py-1" aria-label="Previous week">
            <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
          <span>
            {formatDay(week[0], { weekday: false })} &ndash; {formatDay(week[6], { weekday: false })}
          </span>
          <Link href={`/nutrition?d=${addDays(day, 7)}`} className="px-2 py-1" aria-label="Next week">
            <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-2 flex items-center">
          <ol className="flex flex-1 justify-between">
            {week.map((d, i) => {
              const isDone = done.has(d);
              const selected = d === day;
              return (
                <li key={d}>
                  <Link href={d === today ? "/nutrition" : `/nutrition?d=${d}`} className="flex flex-col items-center gap-1.5" aria-label={`${formatDay(d)}${isDone ? ", finished" : ""}${selected ? ", selected" : ""}`} aria-current={selected ? "date" : undefined}>
                    <span className={`h-1 w-1 rounded-full ${selected ? "bg-zinc-200" : "bg-transparent"}`} />
                    <span className={`text-sm ${selected ? "font-bold text-zinc-100" : "text-zinc-500"}`}>{LETTERS[i]}</span>
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full ${isDone ? "bg-zinc-100 text-zinc-900" : d === today ? "border-2 border-dashed border-zinc-300" : "border-2 border-zinc-700"}`}>
                      {isDone && (
                        <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <div className="ml-3 flex items-center border-l border-zinc-800 pl-3" aria-label={`Logging streak: ${streak} day${streak === 1 ? "" : "s"}`}>
            <span className="relative flex h-11 w-9 items-end justify-center">
              <Flame size={36} strokeWidth={1.5} className="absolute inset-0 m-auto text-zinc-400" aria-hidden="true" />
              <span className="num relative mb-0.5 flex h-5 min-w-5 items-center justify-center bg-zinc-950 px-1 text-xs font-bold text-zinc-100">{streak}</span>
            </span>
          </div>
        </div>
      </section>

      <section className="mt-6 border-t border-zinc-800 pt-4" aria-label="Calories">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Calories</p>
        <div className="mt-2 flex items-baseline justify-between">
          <p className="num">
            <span className="display text-[40px] font-bold leading-none">{Math.round(totals.calories).toLocaleString("en-US")}</span> <span className="font-semibold">cal</span>
            <span className="text-zinc-500"> / {targets.calories ? Math.round(targets.calories).toLocaleString("en-US") : "no target"}</span>
          </p>
          {left !== null && (
            <p className={`num ${left < 0 ? "text-amber-400" : ""}`}>
              <span className="display text-[32px] font-bold leading-none tabular-nums">{Math.abs(left).toLocaleString("en-US")}</span> <span className="text-zinc-400">{left < 0 ? "over" : "left"}</span>
            </p>
          )}
        </div>
        <div className="mt-3">
          <Bar value={totals.calories} target={targets.calories} color="bg-emerald-400" label="Calories eaten" />
        </div>
        {plannedSlot}
      </section>

      <section className="mt-6 border-y border-zinc-800 py-4" aria-label="Macros">
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Carbs", v: totals.carbs, t: targets.carbs, color: "bg-zinc-300" },
            { label: "Fat", v: totals.fat, t: targets.fat, color: "bg-zinc-500" },
            { label: "Protein", v: totals.protein, t: targets.protein, color: "bg-emerald-500" },
          ].map((m) => (
            <div key={m.label}>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{m.label}</p>
              <p className="num mt-1 whitespace-nowrap">
                <span className="display text-[32px] font-bold leading-none">{Math.round(m.v)}</span> <span className="font-semibold">g</span>
                <span className="text-sm text-zinc-500"> / {m.t ? Math.round(m.t) : "--"}</span>
              </p>
              <div className="mt-2">
                <Bar value={m.v} target={m.t} color={m.color} label={`${m.label} eaten`} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-7 flex items-baseline justify-between">
        <h2 className="text-xl font-bold">Meals</h2>
        <Link href={`/nutrition/log${day === today ? "" : `?d=${day}`}`} className="font-semibold text-emerald-400">
          View diary
        </Link>
      </div>

      <div className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
        {DIARY_MEALS.map((m) => {
          const items = meals[m.key] ?? [];
          const cal = items.reduce((a, i) => a + i.calories, 0);
          const prev = yesterday[m.key] ?? [];
          return (
            <MealCard key={m.key} label={m.label} icon={<Icon name={m.key} />} calories={cal} logHref={logHref(m.key)} items={items} day={day}>
              {prev.length > 0 ? (
                <form action={logYesterdayMeal} className="mt-2 border-t border-zinc-800 pt-2">
                  <input type="hidden" name="day" value={day} />
                  <input type="hidden" name="meal" value={m.key} />
                  <SubmitButton pendingText="Adding..." className="block w-full text-left active:opacity-70">
                    <span className="block text-sm font-semibold">Log yesterday&apos;s {m.label.toLowerCase()} again</span>
                    <span className="block truncate text-sm text-zinc-500">{mealSummary(prev)}</span>
                  </SubmitButton>
                </form>
              ) : null}
            </MealCard>
          );
        })}
        {(meals.other ?? []).length > 0 && (
          <section className="py-3" aria-label="Quick add, whole day">
            <div className="flex items-center gap-3">
              <span className="text-zinc-400">
                <Icon name="other" />
              </span>
              <p className="flex-1 font-semibold">Quick add: whole day</p>
              <p className="num text-sm text-zinc-400">{Math.round((meals.other ?? []).reduce((a, i) => a + i.calories, 0))} cal</p>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
