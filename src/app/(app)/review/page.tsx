import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { getToday } from "@/lib/today";
import { loadWeeklyReview } from "@/lib/ai/weekly-run";
import { btnPrimary, card } from "@/components/ui";

export default async function ReviewPage() {
  const { supabase, userId } = await requireUser();
  const today = await getToday();
  const r = await loadWeeklyReview(supabase, userId, today);
  return (
    <main className="mx-auto max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-8">
      <h1 className="text-2xl font-semibold">Weekly review</h1>
      {r ? (
        <>
          <p className="mt-1 text-sm text-zinc-400">
            {formatDay(r.facts.week.start)} to {formatDay(r.facts.week.end)}
          </p>
          <p className="mt-4 text-base text-zinc-200">{r.summary}</p>
          {r.insights.length === 0 ? (
            <section className={`mt-4 ${card}`}>
              <p className="text-sm text-zinc-400">Not enough logged to say anything useful. Log sessions and food this week and the review gets sharper.</p>
            </section>
          ) : (
            <ul className="mt-4 space-y-3">
              {r.insights.map((i) => (
                <li key={i.id} className={card}>
                  <p className="text-sm font-medium text-zinc-100">{i.finding}</p>
                  <p className="mt-1 text-sm text-zinc-400">{i.why}</p>
                  <Link href={i.action.href} className={`${btnPrimary} mt-3 inline-block px-4 py-1.5 text-sm`}>
                    {i.action.label}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-zinc-500">{r.ai ? "Written by AI from your logs. The numbers come from the app." : "Written by the app from your logs."}</p>
        </>
      ) : (
        <section className={`mt-4 ${card}`}>
          <p className="text-sm text-zinc-400">Nothing was planned or logged last week, so there is nothing to review yet.</p>
        </section>
      )}
    </main>
  );
}
