import { card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { applyFuelCut } from "./fuel-actions";
import type { CheckIn, FuelSetup } from "@/lib/fuel-plan";
import { DAY_LABEL, type FuelTargets } from "@/lib/fuel-plan";

/** Today's day type and the weekly check-in: one proposal at a time, applied only when you say so. */
export function FuelCheckInCard({ setup, today, targets, check }: { setup: FuelSetup; today: FuelTargets; targets: { goal: number }; check: CheckIn }) {
  return (
    <section className={`${card} mt-4`}>
      <h2 className="font-medium">
        Today is a {DAY_LABEL[today.type]} day
      </h2>
      <p className="mt-1 text-sm text-zinc-400">
        {today.carbs} g carbs ({today.carbsPerKg} g/kg), {today.protein} g protein, {today.fat} g fat.
        {today.note ? ` ${today.note}` : ""}
      </p>
      <h3 className="mt-4 text-sm font-medium text-zinc-300">Weekly check-in</h3>
      <p className="mt-1 text-sm text-zinc-400">{check.text}</p>
      {check.kind === "cut" && (
        <form action={applyFuelCut} className="mt-3">
          <input type="hidden" name="cut" value={setup.cutKcal + (check.kcal - setup.cutKcal)} />
          <SubmitButton className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 active:bg-zinc-800" pendingText="Saving...">
            Apply: {check.kcal} kcal off Rest and Light days
          </SubmitButton>
        </form>
      )}
      {check.kind === "add" && setup.cutKcal > 0 && (
        <form action={applyFuelCut} className="mt-3">
          <input type="hidden" name="cut" value={Math.max(0, setup.cutKcal - check.kcal)} />
          <SubmitButton className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 active:bg-zinc-800" pendingText="Saving...">
            Apply: put {Math.min(check.kcal, setup.cutKcal)} kcal back
          </SubmitButton>
        </form>
      )}
      <p className="mt-3 text-xs text-zinc-500">Goal weight today {targets.goal} lb. Floor {Math.ceil(setup.weightLb * (1 - setup.bodyFatPct / 100) / (1 - setup.floorPct / 100))} lb ({setup.floorPct}% body fat), never targeted below.</p>
    </section>
  );
}
