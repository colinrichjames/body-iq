import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SubmitButton } from "@/components/submit-button";
import { btnGhost, btnPrimary, card, field } from "@/components/ui";
import { PREF_DAYS } from "@/lib/plan-prefs";
import { sanitizeSeasonPrefs } from "@/lib/season";
import { emptyTemplate, HALVES, pplPreset, SLOT_KINDS, SLOT_LABEL } from "@/lib/week-template";
import { clearTemplate, loadPreset, saveTemplate } from "../../../season/template-actions";
import { LocationSetting } from "./location-setting";

export default async function TemplatePage({ searchParams }: { searchParams: Promise<{ error?: string; preset?: string }> }) {
  const { error, preset } = await searchParams;
  const { supabase, userId } = await requireUser();
  const { data: prof } = await supabase.from("profiles").select("plan_prefs,training_prefs").eq("id", userId).maybeSingle<{ plan_prefs: unknown; training_prefs: { days?: number[]; longDay?: number } | null }>();
  const p = sanitizeSeasonPrefs(prof?.plan_prefs, prof?.training_prefs);
  const t = preset === "ppl" ? pplPreset() : (p.template ?? emptyTemplate());

  return (
    <main className="mx-auto w-full max-w-md md:max-w-2xl lg:max-w-4xl px-5 py-8">
      <Link href="/settings/plan" className="text-sm text-zinc-400">&larr; Plan preferences</Link>
      <h1 className="mt-3 text-[28px] font-bold leading-tight">Weekly template</h1>
      <p className="mt-1 text-zinc-400">The shape of every week. Your season plan decides how much training each week holds (phases, deloads, tapers); the template decides which session goes where. Nothing is ever placed in a blackout.</p>
      {preset === "ppl" && <p className="mt-3 text-sm text-zinc-300">Push / Pull / Legs preset loaded. Add your swim, bike and run slots, then save.</p>}
      {p.template && !preset && <p className="mt-3 text-sm text-zinc-400">Template is on. Training days, sessions per week, pool days, the split and the strength slider are ignored while it is.</p>}
      {error && <p className="mt-4 rounded-xl border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-300">{error}</p>}

      <form action={saveTemplate} className="mt-5 space-y-3">
        {PREF_DAYS.map((d) => (
          <section key={d.dow} className={`${card} space-y-3`} aria-label={d.long}>
            <h2 className="text-[17px] font-semibold">{d.long}</h2>
            {HALVES.map((h) => {
              const slot = t.days[d.dow][h];
              return (
                <div key={h} className="flex items-center gap-2">
                  <span className="w-8 shrink-0 text-xs font-semibold uppercase text-zinc-500">{h}</span>
                  <select name={`slot_${d.dow}_${h}`} defaultValue={slot?.kind ?? "rest"} aria-label={`${d.long} ${h.toUpperCase()}`} className={`${field} min-w-0 flex-1 py-2.5`}>
                    <option value="rest">Rest</option>
                    {SLOT_KINDS.map((k) => (
                      <option key={k} value={k}>{SLOT_LABEL[k]}</option>
                    ))}
                  </select>
                  <label className="flex shrink-0 items-center gap-1 text-xs text-zinc-400">
                    <input type="checkbox" name={`long_${d.dow}_${h}`} defaultChecked={!!slot?.long} className="size-5 accent-emerald-500" />
                    Long
                  </label>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-4 border-t border-zinc-800 pt-3 text-sm text-zinc-400">
              <span className="text-xs">Can&apos;t train:</span>
              {HALVES.map((h) => (
                <label key={h} className="flex items-center gap-2">
                  <input type="checkbox" name={`blackout_${d.dow}_${h}`} defaultChecked={t.blackout[d.dow][h]} className="size-5 accent-emerald-500" />
                  {h.toUpperCase()} (work)
                </label>
              ))}
            </div>
          </section>
        ))}
        <p className="text-xs text-zinc-500">&quot;Long&quot; marks the week&apos;s long ride, long run or HYROX simulation. A long ride in Build and Peak is followed by a brick run when the race has one.</p>
        <SubmitButton className={`${btnPrimary} w-full`} pendingText="Saving...">Save template and preview the plan</SubmitButton>
      </form>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <form action={loadPreset}>
          <button type="submit" className={`${btnGhost} w-full`}>Load Push / Pull / Legs</button>
        </form>
        <form action={clearTemplate}>
          <button type="submit" className={`${btnGhost} w-full`}>Turn template off</button>
        </form>
      </div>

      <section className={`${card} mt-6 space-y-3`}>
        <h2 className="text-[17px] font-semibold">Weather checks</h2>
        <p className="text-sm text-zinc-400">Swole Mate reads the free Open-Meteo forecast for where you train and suggests a swap when a ride or run lands on a storm, heavy rain, dangerous wind or heat. It only suggests. Nothing moves until you confirm.</p>
        <LocationSetting current={p.weather?.label ?? null} />
      </section>

      <Link href="/settings/plan/library" className="mt-6 block rounded-2xl bg-zinc-900 p-5 text-[17px] font-semibold">
        Session library &rarr;
        <span className="mt-1 block text-sm font-normal text-zinc-400">Your own exercises, and your own plan for a sport.</span>
      </Link>
    </main>
  );
}
