import { Apple, Dumbbell } from "lucide-react";
import { addDays, formatDay } from "@/lib/dates";
import type { NutritionDay, Workout } from "@/lib/types";
import { MiniBars } from "./mini-bars";
import { PillarCard } from "./pillar-card";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

/** Seven days ending today, oldest first, with a one-letter weekday label each. */
function lastSeven(today: string) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return {
    days,
    labels: days.map(
      (d) => DAY_LETTERS[new Date(`${d}T12:00:00Z`).getUTCDay()],
    ),
  };
}

/** Train: minutes completed per day this week, today highlighted. */
export function TrainCard({
  today,
  workouts,
}: {
  today: string;
  workouts: Workout[];
}) {
  const { days, labels } = lastSeven(today);
  const done = workouts.filter((w) => w.status === "completed");
  const perDay = days.map((d) =>
    done
      .filter((w) => w.workout_date === d)
      .reduce(
        (m, w) => m + (w.actual_duration_min ?? w.planned_duration_min ?? 0),
        0,
      ),
  );
  const total = perDay.reduce((a, b) => a + b, 0);
  const sessions = done.filter(
    (w) => w.workout_date >= days[0] && w.workout_date <= today,
  ).length;
  return (
    <PillarCard
      pillar="train"
      icon={Dumbbell}
      label="Train"
      href="/workouts"
      hero={{
        value: total,
        unit: "min",
        caption: `${sessions} session${sessions === 1 ? "" : "s"} this week`,
      }}
    >
      <MiniBars
        values={perDay}
        labels={labels}
        color="train"
        label={`Minutes trained per day, last 7 days: ${perDay.join(", ")}`}
      />
    </PillarCard>
  );
}

/** Fuel: calories logged per day this week, today highlighted. */
export function FuelCard({
  today,
  nutrition,
  target,
}: {
  today: string;
  nutrition: NutritionDay[];
  target: number | null;
}) {
  const { days, labels } = lastSeven(today);
  const perDay = days.map((d) =>
    Math.round(nutrition.find((n) => n.day === d)?.calories ?? 0),
  );
  const todayCal = perDay[6];
  return (
    <PillarCard
      pillar="fuel"
      icon={Apple}
      label="Fuel"
      href="/nutrition"
      hero={{
        value: todayCal.toLocaleString("en-US"),
        unit: "kcal",
        caption: target
          ? `of ${target.toLocaleString("en-US")} today`
          : "today",
      }}
    >
      <MiniBars
        values={perDay}
        labels={labels}
        color="fuel"
        label={`Calories per day, last 7 days: ${perDay.join(", ")}`}
      />
    </PillarCard>
  );
}

/** Highlights: plain sentence cards built only from the insight sentences the app already produces. */
export function Highlights({
  bullets,
  today,
}: {
  bullets: string[];
  today: string;
}) {
  if (bullets.length === 0) return null;
  return (
    <section aria-label="Highlights" className="mt-8">
      <h2 className="text-[22px] font-bold">Highlights</h2>
      <ul className="mt-3 space-y-3">
        {bullets.slice(0, 4).map((b, i) => (
          <li key={i} className="rounded-2xl bg-zinc-900 p-5">
            <p className="text-sm text-zinc-500">{formatDay(today)}</p>
            <p className="mt-2 text-[17px] font-semibold leading-snug">{b}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
