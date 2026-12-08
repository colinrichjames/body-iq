import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { btnPrimary, card, field } from "@/components/ui";
import { PREF_DAYS } from "@/lib/plan-prefs";
import { sanitizeSeasonPrefs } from "@/lib/season";
import { savePlanPreferences } from "../../season/actions";

function DayChips({ name, selected, label }: { name: string; selected: number[]; label: string }) {
  return (
    <fieldset>
      <legend className="text-sm text-zinc-400">{label}</legend>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {PREF_DAYS.map((d) => (
          <label key={d.dow} className="block">
            <input type="checkbox" name={name} value={d.dow} defaultChecked={selected.includes(d.dow)} className="peer sr-only" />
            <span className="block cursor-pointer rounded-lg bg-zinc-700 py-2.5 text-center text-xs text-zinc-300 peer-checked:bg-emerald-500 peer-checked:font-semibold peer-checked:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-zinc-100">{d.short}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Toggle = ({ name, checked, label, hint }: { name: string; checked: boolean; label: string; hint?: string }) => (
  <label className="flex items-start gap-3 text-sm">
    <input type="checkbox" name={name} defaultChecked={checked} className="mt-0.5 size-5 accent-emerald-500" />
    <span>
      {label}
      {hint && <span className="mt-0.5 block text-xs text-zinc-500">{hint}</span>}
    </span>
  </label>
);

export default async function PlanPreferencesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, userId } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const p = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/settings" className="text-sm text-zinc-400">&larr; Settings</Link>
      <h1 className="mt-3 text-[28px] font-bold leading-tight">Plan preferences</h1>
      <p className="mt-1 text-zinc-400">Swole builds one season plan from these. After you save, you see exactly what would change before anything is applied.</p>
      {error && <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      <Link href="/settings/plan/template" className="mt-5 block rounded-2xl bg-zinc-900 p-5 text-[17px] font-semibold">
        Weekly template &rarr;
        <span className="mt-1 block text-sm font-normal text-zinc-400">{p.template ? "On. Your own week: AM and PM slots, work blackouts, push / pull / legs." : "Set the shape of every week: sessions per AM and PM slot, and the times you can't train."}</span>
      </Link>

      <form action={savePlanPreferences} className="mt-5 space-y-4">
        <section className={`${card} space-y-4`}>
          <h2 className="text-[17px] font-semibold">Your week</h2>
          <DayChips name="day" selected={p.days} label="Days you can train" />
          <DayChips name="rest" selected={p.restDays} label="Fixed rest days (always off)" />
          <DayChips name="pool" selected={p.poolDays} label="Pool days (swims only on these)" />
          <label className="block text-sm text-zinc-400">
            Long session day
            <select name="long_day" defaultValue={p.longDay} className={`${field} mt-1`}>
              {PREF_DAYS.map((d) => <option key={d.dow} value={d.dow}>{d.long}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-zinc-400">
              Max hours per week
              <input name="max_hours" type="number" min={2} max={30} step={0.5} defaultValue={p.maxHours} className={`${field} mt-1`} />
            </label>
            <label className="block text-sm text-zinc-400">
              Sessions per week
              <input name="sessions" type="number" min={2} max={14} defaultValue={p.sessionsPerWeek} className={`${field} mt-1`} />
            </label>
          </div>
          <Toggle name="two_a_days" checked={p.twoADays} label="Allow two-a-days" hint="A second easy or strength session on the same day. Never two hard sessions." />
        </section>

        <section className={`${card} space-y-4`}>
          <h2 className="text-[17px] font-semibold">Training focus</h2>
          <label className="block text-sm text-zinc-400">
            Strength to endurance
            <input name="emphasis" type="range" min={0} max={100} step={5} defaultValue={p.emphasis} className="mt-2 w-full accent-emerald-500" />
            <span className="mt-1 flex justify-between text-xs text-zinc-500"><span>Strength</span><span>Endurance</span></span>
          </label>
          <Toggle name="maintain_strength" checked={p.maintainStrength} label="Maintain strength during endurance builds" hint="Keeps one lighter strength session a week even when endurance leads." />
          <label className="block text-sm text-zinc-400">
            Strength split
            <select name="split" defaultValue={p.split ? "ppl" : "auto"} className={`${field} mt-1`}>
              <option value="auto">Let the plan decide</option>
              <option value="ppl">Push / Pull / Legs on set days</option>
            </select>
            <span className="mt-1 block text-xs text-zinc-500">A split replaces the plan&apos;s own strength sessions. Legs sit out the taper and race week. A day that is a rest day or a race day skips that session. The split uses three of your weekly sessions, so raise Sessions per week if endurance sessions drop out.</span>
          </label>
          <div className="grid grid-cols-3 gap-3">
            {([["push", "Push", 0], ["pull", "Pull", 2], ["legs", "Legs", 4]] as const).map(([key, label, fallback]) => (
              <label key={key} className="block text-sm text-zinc-400">
                {label} day
                <select name={`split_${key}`} defaultValue={p.split?.[key] ?? fallback} className={`${field} mt-1`}>
                  {PREF_DAYS.map((d) => <option key={d.dow} value={d.dow}>{d.short}</option>)}
                </select>
              </label>
            ))}
          </div>
          <label className="block text-sm text-zinc-400">
            Deload week
            <select name="deload" defaultValue={p.deloadEvery} className={`${field} mt-1`}>
              <option value={4}>Every 4th week</option>
              <option value={3}>Every 3rd week</option>
            </select>
          </label>
        </section>

        <section className={`${card} space-y-4`}>
          <h2 className="text-[17px] font-semibold">When things change</h2>
          <label className="block text-sm text-zinc-400">
            Missed sessions
            <select name="missed" defaultValue={p.missed} className={`${field} mt-1`}>
              <option value="drop">Drop them (default)</option>
              <option value="shift">Shift the following sessions</option>
              <option value="gap">Leave a gap</option>
            </select>
          </label>
          <label className="block text-sm text-zinc-400">
            When races or preferences change
            <select name="rebuild" defaultValue={p.rebuild} className={`${field} mt-1`}>
              <option value="ask">Ask before regenerating (default)</option>
              <option value="auto">Regenerate automatically, with Undo</option>
            </select>
          </label>
        </section>

        <SubmitButton className={`${btnPrimary} w-full`} pendingText="Saving...">Save and preview changes</SubmitButton>
      </form>
    </main>
  );
}
