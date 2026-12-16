import { SubmitButton } from "@/components/submit-button";
import { btnPrimary, field } from "@/components/ui";
import { savePlannedCalories } from "@/app/(app)/nutrition/actions";
import type { DayPlan } from "@/lib/targets";

const n = (v: number | null) => (v === null ? "--" : Math.round(v).toLocaleString("en-US"));

/** Planned (the goal you set) next to Today (calculated), the one-line formula, and the one editor for the planned number. Same component on Fuel and Settings. */
export function PlannedCalories({ plan, proteinLocked, allowOver, returnTo, open = false }: { plan: DayPlan; proteinLocked: boolean; allowOver: boolean; returnTo: "/nutrition" | "/settings"; open?: boolean }) {
  return (
    <section id="planned-calories" className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3" aria-label="Planned calories">
      <div className="flex items-start justify-between gap-3">
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Planned</p>
            <p className="num text-xl font-bold">{plan.planned ? n(plan.planned) : "Not set"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Today</p>
            <p className="num text-xl font-bold">{n(plan.today.calories)}</p>
          </div>
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-400">{plan.line}</p>
      <details className="mt-2" open={open}>
        <summary className="cursor-pointer text-sm font-medium text-emerald-400">{plan.planned ? "Edit planned calories" : "Set planned calories"}</summary>
        <form action={savePlannedCalories} className="mt-3 space-y-3">
          <input type="hidden" name="return_to" value={returnTo} />
          <label className="block">
            <span className="mb-1 block text-xs text-zinc-400">Planned calories (the goal you set)</span>
            <input name="planned_calories" type="number" inputMode="numeric" min={800} max={10000} required defaultValue={plan.planned ?? ""} className={field} />
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="protein_locked" defaultChecked={proteinLocked} />
            Lock protein (keep it fixed when planned calories change)
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" name="allow_over_plan" defaultChecked={allowOver} />
            Let today go past planned + 15% on heavy training days
          </label>
          <p className="text-xs text-zinc-500">Saving rescales your protein, carbs and fat to the new number. Today adds a training adjustment, capped at +15% of planned unless you turn that on.</p>
          <SubmitButton pendingText="Saving..." className={`${btnPrimary} w-full`}>
            Save planned calories
          </SubmitButton>
        </form>
      </details>
    </section>
  );
}
