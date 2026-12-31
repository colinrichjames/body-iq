import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/dates";
import { dowName, hoursText, timeLabel, toMin } from "@/lib/day-plan";
import { isCard } from "@/lib/share-card";
import { SPORT_NAME } from "@/lib/sport";

export const metadata: Metadata = { title: "Shared training | Swole", robots: { index: false, follow: false } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A day or week someone shared. Read-only, no sign-in. It shows the snapshot and nothing the owner left switched off. */
export default async function SharedCardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_shared_card", { p_token: token });
  const card = (data as { snapshot: unknown }[] | null)?.[0]?.snapshot;
  if (!isCard(card)) notFound();
  const week = card.kind === "week";

  return (
    <main className="mx-auto w-full max-w-md px-5 py-8">
      <p className="text-xs font-semibold uppercase tracking-wide text-train">Shared {week ? "week" : "day"}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{card.title}</h1>
      <ol className="mt-5 space-y-3">
        {card.days.map((d) => {
          const total = d.sessions.reduce((n, s) => n + (s.minutes ?? 0), 0);
          return (
            <li key={d.date} className="rounded-2xl bg-zinc-900 p-5">
              {week && (
                <p className="font-semibold">
                  {dowName(d.date)} <span className="font-normal text-zinc-400">{formatDay(d.date, { weekday: false })}</span>
                  {d.work && <span className="ml-2 text-sm font-normal text-zinc-400">{d.work}</span>}
                </p>
              )}
              {!week && d.work && <p className="text-sm text-zinc-400">Work: {d.work}</p>}
              {d.sessions.length === 0 ? (
                <p className="mt-1 text-zinc-400">Rest</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {d.sessions.map((s, i) => (
                    <li key={i}>
                      <span className="text-[17px] font-semibold">{s.start ? `${timeLabel(toMin(s.start))} ` : ""}{s.title}</span>
                      <span className="text-sm text-zinc-400"> · {SPORT_NAME[s.sport as keyof typeof SPORT_NAME] ?? s.sport}{s.minutes ? ` · ${hoursText(s.minutes)}` : ""}{s.status === "completed" ? " · done" : ""}</span>
                    </li>
                  ))}
                </ul>
              )}
              {week && total > 0 && <p className="num mt-1 text-xs text-zinc-500">{hoursText(total)} training</p>}
              {d.food && (
                <div className="mt-3 border-t border-zinc-800 pt-3 text-sm text-zinc-300">
                  <p className="num">{[d.food.calories !== null ? `${d.food.calories} cal` : null, d.food.protein !== null ? `${d.food.protein} g protein` : null, d.food.carbs !== null ? `${d.food.carbs} g carbs` : null, d.food.fat !== null ? `${d.food.fat} g fat` : null].filter(Boolean).join(" · ")}</p>
                  {d.food.meals.map((m, i) => (
                    <p key={i} className="text-zinc-400">{m.meal}: {m.name}</p>
                  ))}
                </div>
              )}
              {d.pantry && d.pantry.length > 0 && (
                <ul className="mt-3 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
                  {d.pantry.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {card.weight && <p className="num mt-4 text-sm text-zinc-300">{[card.weight.lb !== null ? `Weight ${card.weight.lb} lb` : null, card.weight.bodyFatPct !== null ? `Body fat ${card.weight.bodyFatPct}%` : null].filter(Boolean).join(" · ")}</p>}
      {card.grocery && card.grocery.length > 0 && (
        <section className="mt-4 rounded-2xl bg-zinc-900 p-5">
          <h2 className="text-sm text-zinc-400">Grocery list</h2>
          <ul className="mt-2 text-sm">
            {card.grocery.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-4 text-xs text-zinc-500">Updated {formatDay(card.updated.slice(0, 10), { weekday: false })}</p>
      <Link href="/login" className="mt-6 block rounded-xl bg-train px-5 py-3 text-center font-semibold text-ink active:opacity-80">Train with Swole</Link>
      <p className="mt-3 text-center text-xs text-zinc-500">Swole is a free training, nutrition and recovery app.</p>
    </main>
  );
}
