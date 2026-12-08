import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { btnPrimary, card, field } from "@/components/ui";
import { MOVEMENTS } from "@/lib/exercise-catalog";
import { formatPinned } from "@/lib/pinned-plan";
import { sanitizeSeasonPrefs } from "@/lib/season";
import { PIN_DISCIPLINES } from "@/lib/template-fill";
import { saveLibrary } from "../../../season/template-actions";

const HINT: Record<string, string> = {
  strength: "Upper A | 55\nBench press 4x8 @ 135\nRow 4x8\n\nLower A\nSquat 4x6",
  bike: "Sweet spot | 75\n4 x 10 min at sweet spot, 5 min easy between.",
  run: "Tempo | 50\n20 min at threshold inside an easy run.",
  swim: "Endurance | 45\nWarm up 200 m, then 5 x 300 m steady.",
  hyrox: "Stations | 50\nSkiErg 500 m, sled push 2 x 25 m, wall balls 40, row 500 m.",
};

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, userId } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const p = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/settings/plan/template" className="text-sm text-zinc-400">&larr; Weekly template</Link>
      <h1 className="mt-3 text-[28px] font-bold leading-tight">Session library</h1>
      <p className="mt-1 text-zinc-400">These feed your weekly template. Strength sessions use your exercises first; a plan you pin for a sport replaces the generated sessions for it.</p>
      {error && <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      <form action={saveLibrary} className="mt-5 space-y-4">
        <section className={`${card} space-y-3`}>
          <h2 className="text-[17px] font-semibold">Your exercises</h2>
          <p className="text-sm text-zinc-400">One or more per movement, separated by commas. The first is used; leave blank to use Swole&apos;s default.</p>
          {MOVEMENTS.map((m) => (
            <label key={m.id} className="block text-sm text-zinc-400">
              {m.label}
              <input name={`lib_${m.id}`} defaultValue={(p.library[m.id] ?? []).join(", ")} placeholder={m.options[0].name} className={`${field} mt-1`} />
            </label>
          ))}
        </section>

        {PIN_DISCIPLINES.map((d) => (
          <section key={d} className={`${card} space-y-3`}>
            <h2 className="text-[17px] font-semibold capitalize">My {d} plan</h2>
            <p className="text-sm text-zinc-400">
              Sessions separated by a blank line. First line is the title (add | and minutes). {d === "strength" ? "Then one exercise a line: name, sets x reps, @ weight." : "Then the instructions."} Sessions repeat in order through your {d} slots. Deload, taper and recovery weeks scale them, and the preview shows by how much. Leave empty to let Swole generate {d}.
            </p>
            <input name={`pin_${d}_name`} defaultValue={p.pins[d]?.name ?? ""} placeholder={`My ${d} plan`} className={field} aria-label={`${d} plan name`} />
            <textarea name={`pin_${d}`} rows={6} defaultValue={p.pins[d] ? formatPinned(p.pins[d]!.sessions) : ""} placeholder={HINT[d]} className={`${field} font-mono text-sm`} aria-label={`${d} plan sessions`} />
          </section>
        ))}
        <SubmitButton className={`${btnPrimary} w-full`} pendingText="Saving...">Save and preview the plan</SubmitButton>
      </form>
    </main>
  );
}
