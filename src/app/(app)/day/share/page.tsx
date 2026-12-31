import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, card } from "@/components/ui";
import { OPTION_LABEL, cardText, isCard, sanitizeOptions } from "@/lib/share-card";
import { CopyShare } from "./copy-share";
import { ShareOptionFields } from "./options";
import { refreshShare, revokeShare, revokeWorkoutShare } from "./actions";

export default async function SharedLinksPage() {
  const { supabase } = await requireUser();
  const [sharesRes, wRes] = await Promise.all([
    supabase.from("shares").select("id,token,kind,anchor,options,snapshot,updated_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("workouts").select("id,title,workout_date,share_token").not("share_token", "is", null).order("workout_date", { ascending: false }).limit(50),
  ]);
  const shares = sharesRes.data ?? [];
  const links = wRes.data ?? [];

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <Link href="/day" className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Today</Link>
      <h1 className="display mt-3 text-[34px] font-bold leading-none">Shared links</h1>
      <p className="mt-1 text-sm text-zinc-400">Anyone with a link can read it, no sign-in. Stop a link and it stops opening.</p>

      <h2 className="mt-6 text-[22px] font-bold">Days and weeks</h2>
      {shares.length === 0 && <p className="mt-2 text-zinc-400">None yet. Use &ldquo;Share this day&rdquo; or &ldquo;Share this week&rdquo; on the day page.</p>}
      <ul className="mt-2 space-y-3">
        {shares.map((r) => {
          const opts = sanitizeOptions(r.options);
          const on = Object.entries(opts).filter(([, v]) => v).map(([k]) => OPTION_LABEL[k as keyof typeof OPTION_LABEL]);
          const snap = isCard(r.snapshot) ? r.snapshot : null;
          return (
            <li key={r.id} className={card}>
              <p className="font-semibold">{r.kind === "week" ? "Week of" : "Day:"} {formatDay(String(r.anchor), { weekday: r.kind === "day", year: false })}</p>
              <p className="text-sm text-zinc-400">{on.length ? `Also shows: ${on.join(", ")}` : "Training only"} · updated {formatDay(String(r.updated_at).slice(0, 10), { weekday: false })}</p>
              <div className="mt-3">{snap && <CopyShare path={`/s/${r.token}`} text={cardText(snap)} title={snap.title} />}</div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-link">Change what it shows</summary>
                <form action={refreshShare} className="mt-3 space-y-3">
                  <input type="hidden" name="id" value={r.id} />
                  <ShareOptionFields value={opts} />
                  <SubmitButton pendingText="Updating..." className={btnGhost}>Update link</SubmitButton>
                </form>
              </details>
              <form action={revokeShare} className="mt-3">
                <input type="hidden" name="id" value={r.id} />
                <button className="text-sm text-zinc-400 underline">Stop sharing</button>
              </form>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 text-[22px] font-bold">Single workouts</h2>
      {links.length === 0 && <p className="mt-2 text-zinc-400">No shared workouts.</p>}
      <ul className="mt-2 divide-y divide-zinc-800 border-y border-zinc-800">
        {links.map((w) => (
          <li key={w.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <Link href={`/workouts/${w.id}`} className="block truncate font-semibold">{w.title}</Link>
              <p className="text-sm text-zinc-400">{formatDay(String(w.workout_date), { weekday: false })}</p>
            </div>
            <form action={revokeWorkoutShare}>
              <input type="hidden" name="id" value={w.id} />
              <button className="text-sm text-zinc-400 underline">Stop sharing</button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
