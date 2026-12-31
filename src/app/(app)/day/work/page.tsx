import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { sanitizePattern } from "@/lib/day-plan";
import type { Profile } from "@/lib/types";
import { btnPrimary, card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { WorkFields } from "../day-parts";
import { saveWorkPattern } from "../actions";

const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The default week: where you work, hours and commute for each weekday. Any date can still be changed on its own. */
export default async function WorkPatternPage() {
  const { supabase, userId } = await requireUser();
  const { data: profile } = await supabase.from("profiles").select("work_pattern").eq("id", userId).maybeSingle<Pick<Profile, "work_pattern">>();
  const pattern = sanitizePattern(profile?.work_pattern);
  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 pb-28 pt-6">
      <Link href="/day" className="inline-flex items-center gap-1 text-sm text-zinc-400">
        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Day
      </Link>
      <h1 className="display mt-3 text-[34px] font-bold leading-none">Default week</h1>
      <p className="mt-2 text-sm text-zinc-400">Where you work on a normal week. Swole uses it to put sessions around work and to suggest which day suits a long one. Change any single date from the day or week view.</p>
      <form action={saveWorkPattern} className="mt-5 space-y-4">
        {NAMES.map((n, i) => (
          <section key={n} className={card}>
            <h2 className="mb-3 font-semibold">{n}</h2>
            <WorkFields w={pattern[i] ?? null} prefix={`d${i}_`} allowNone />
          </section>
        ))}
        <SubmitButton pendingText="Saving..." className={`${btnPrimary} w-full`}>Save default week</SubmitButton>
      </form>
    </main>
  );
}
