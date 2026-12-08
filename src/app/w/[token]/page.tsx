import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/dates";
import { fmtDist, type DistUnit } from "@/lib/distance";
import { exerciseLabel } from "@/lib/share-workout";
import { SPORT_NAME } from "@/lib/sport";
import type { Workout } from "@/lib/types";

export const metadata: Metadata = { title: "Shared workout | Swole", robots: { index: false, follow: false } };

type Shared = Pick<Workout, "title" | "sport" | "workout_date" | "planned_duration_min" | "planned_distance_km" | "distance_unit" | "description" | "structure">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A workout someone shared with you. Open to anyone with the link, read-only, plan only. */
export default async function SharedWorkoutPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_shared_workout", { p_token: token });
  const w = (data as Shared[] | null)?.[0];
  if (!w) notFound();

  const unit: DistUnit = (w.distance_unit as DistUnit | null) ?? "mi";
  const facts = [SPORT_NAME[w.sport as keyof typeof SPORT_NAME] ?? w.sport, w.planned_duration_min ? `${w.planned_duration_min} min` : null, w.planned_distance_km ? fmtDist(Number(w.planned_distance_km), unit) : null].filter(Boolean).join(" · ");
  const s = w.structure;

  return (
    <main className="mx-auto w-full max-w-md px-5 py-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-train">Shared workout</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{w.title}</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {formatDay(w.workout_date, { weekday: true })} · {facts}
      </p>
      {w.description && !s?.exercises?.length && !s?.blocks?.length && <p className="mt-4 text-sm text-zinc-300">{w.description}</p>}

      {s?.exercises?.length ? (
        <section className="mt-5 rounded-2xl bg-zinc-900 p-5">
          <h2 className="text-sm text-zinc-400">{s.rounds ? `${s.rounds} rounds${s.rest_sec ? `, rest ${s.rest_sec}s between rounds` : ""}` : "Session"}</h2>
          <ul className="mt-3 space-y-2">
            {s.exercises.map((e, i) => (
              <li key={i} className="text-[17px] font-semibold">
                {exerciseLabel(e)}
              </li>
            ))}
          </ul>
        </section>
      ) : s?.blocks?.length ? (
        <section className="mt-5 rounded-2xl bg-zinc-900 p-5">
          <h2 className="text-sm text-zinc-400">Session</h2>
          <ul className="mt-3 space-y-3">
            {s.blocks.map((b, i) => (
              <li key={i}>
                <p className="font-semibold">
                  {b.name}
                  {b.minutes ? <span className="font-normal text-zinc-400"> · {b.minutes} min</span> : null}
                </p>
                {b.detail && <p className="text-sm text-zinc-400">{b.detail}</p>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Link href="/login" className="mt-6 block rounded-xl bg-train px-5 py-3 text-center font-semibold text-ink active:opacity-80">
        Train with Swole
      </Link>
      <p className="mt-3 text-center text-xs text-zinc-500">Swole is a free training, nutrition and recovery app.</p>
    </main>
  );
}
