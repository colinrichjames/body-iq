import { Check } from "lucide-react";
import { SWOLE } from "@/lib/swole-voice";
import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { sessionOverview, splitTitle } from "@/lib/session-overview";
import type { Workout } from "@/lib/types";
import { btnGhost, btnPrimary } from "./ui";

const LEVEL_STYLE = { Easy: "text-zinc-300 border-zinc-700", Moderate: "text-zinc-100 border-zinc-500", Hard: "text-zinc-950 border-zinc-100 bg-zinc-100" } as const;

export type FoodSummary = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  targets: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };
  label: string;
  note: string | null;
  lines: string[];
  streak: number;
  streakDone: boolean;
};

/** The top of the home page: today's session or sessions in enough detail to start, plus today's food with a log button. */
export function TodayOverview({ today, todays, tomorrow, food }: { today: string; todays: Workout[]; tomorrow: Workout[]; food?: FoodSummary }) {
  const sessions = [...todays].sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"));
  return (
    <section aria-label="Today's overview" className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Today</h2>
        <span className="text-sm text-zinc-500">{formatDay(today)}</span>
      </div>
      <article className="mt-3 border-t border-zinc-800 pt-4" aria-label="Training" data-testid="today-training">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Train</h3>
        {sessions.length === 0 ? (
          <div className="mt-2">
            <p className="text-zinc-200">Nothing planned today. Recovery is how you get swole, or add a workout.</p>
            {tomorrow.length > 0 && <p className="mt-1 text-sm text-zinc-500">Tomorrow: {tomorrow.map((w) => w.title).join(", ")}</p>}
            <Link href="/workouts/new" className={`${btnGhost} mt-4 block text-center`}>
              Add a workout
            </Link>
          </div>
        ) : (
          <div className="mt-3 divide-y divide-zinc-800">
            {sessions.map((w) => (
              <SessionItem key={w.id} w={w} />
            ))}
          </div>
        )}
      </article>
      {food && <FoodCard food={food} />}
    </section>
  );
}

function SessionItem({ w }: { w: Workout }) {
  const o = sessionOverview(w, w.distance_unit ?? "mi");
  const done = w.status === "completed";
  const skipped = w.status === "skipped";
  const { type, name } = splitTitle(w.sport, w.title);
  return (
    <div className="py-4 first:pt-0 last:pb-0" data-testid="today-session">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{type}</p>
          <Link href={`/workouts/${w.id}`} className={`display mt-1 block text-2xl font-bold ${done || skipped ? "text-zinc-400" : ""}`}>
            {done && <Check aria-label="Done" size={14} strokeWidth={2.5} className="mr-1 inline text-emerald-400" />}
            {name}
          </Link>
        </div>
        {!done && !skipped && <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${LEVEL_STYLE[o.level]}`}>{o.level}</span>}
        {done && <span className="shrink-0 text-sm text-zinc-300">Done</span>}
        {skipped && <span className="shrink-0 text-sm text-zinc-500">Skipped</span>}
        {w.status === "in_progress" && <span className="shrink-0 text-sm text-zinc-100">In progress</span>}
      </div>

      {o.facts.length > 0 && <p className="num mt-2 text-sm text-zinc-300">{o.facts.join(" · ")}</p>}
      {o.pace && <p className="mt-0.5 text-sm text-zinc-400">{o.pace}</p>}
      {!done && !skipped && o.blurb && <p className="mt-2 text-sm text-zinc-400">{o.blurb}</p>}
      {!done && !skipped && o.lines.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-zinc-300" aria-label="What's in this session">
          {o.lines.map((l, i) => (
            <li key={i} className="flex gap-2">
              <span aria-hidden className="text-zinc-600">&bull;</span>
              <span>{l}</span>
            </li>
          ))}
          {o.more > 0 && <li className="text-zinc-500">+{o.more} more</li>}
        </ul>
      )}
      {!done && !skipped && o.rest && <p className="mt-2 text-xs text-zinc-500">{o.rest.charAt(0).toUpperCase() + o.rest.slice(1)}</p>}

      <div className="mt-4 flex gap-2">
        {o.start && (
          <Link href={`/workouts/${w.id}/start`} className={`${btnPrimary} flex-1 text-center`}>
            {o.start}
          </Link>
        )}
        <Link href={`/workouts/${w.id}`} className={`${btnGhost} ${o.start ? "" : "flex-1 text-center"}`}>
          {o.start ? "Details" : "View workout"}
        </Link>
      </div>
    </div>
  );
}

function FoodCard({ food }: { food: FoodSummary }) {
  const t = food.targets;
  const macros = [
    { label: "Protein", v: food.protein, t: t.protein },
    { label: "Carbs", v: food.carbs, t: t.carbs },
    { label: "Fat", v: food.fat, t: t.fat },
  ];
  return (
    <article className="mt-6 border-t border-zinc-800 pt-4" aria-label="Fuel" data-testid="today-food">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Fuel</h3>
        <span className="text-xs text-zinc-500">{food.label}</span>
      </div>
      {food.calories > 0 ? (
        <div className="mt-2">
          <p className="num flex items-baseline gap-2">
            <span className="display text-[40px] font-bold leading-none">{food.calories}</span>
            <span className="text-sm text-zinc-500">/ {t.calories ?? "--"} cal</span>
          </p>
          <dl className="mt-4 grid grid-cols-3 divide-x divide-zinc-800 border-y border-zinc-800">
            {macros.map((m) => (
              <div key={m.label} className="px-3 py-3 first:pl-0">
                <dt className="text-xs text-zinc-500">{m.label}</dt>
                <dd className="num mt-1 text-xl font-bold">
                  {m.v}
                  <span className="text-sm font-normal text-zinc-500"> / {m.t ?? "--"} g</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="mt-2 text-sm text-zinc-500">Nothing logged. Swole can&apos;t run on empty. Target {t.calories ? `${t.calories} cal` : "not set"}.</p>
      )}
      {food.lines.map((l, i) => (
        <p key={i} className={`text-xs ${i === 0 ? "mt-3" : "mt-1"} text-zinc-500`}>
          {l}
        </p>
      ))}
      {food.note && <p className="mt-2 text-xs text-zinc-400">{food.note}</p>}
      {food.streak > 0 && (
        <p className="mt-2 text-xs text-zinc-400">
          {SWOLE.streak(food.streak)}
          {food.streakDone ? "" : ". Finish today to extend it"}.
        </p>
      )}
      <Link href="/nutrition" className={`${btnPrimary} mt-4 block text-center`}>
        Log food
      </Link>
    </article>
  );
}
