import { Flag } from "lucide-react";
import { SEASON_PHASE_LABEL, phaseRuns, type SeasonPhase, type SeasonWeek } from "@/lib/season";

export const PHASE_BG: Record<SeasonPhase, string> = {
  base: "bg-zinc-600",
  build: "bg-train/60",
  peak: "bg-train",
  taper: "bg-zinc-400",
  race: "bg-zinc-100",
  recovery: "bg-recover/70",
  maintain: "bg-zinc-500",
};

type Marker = { id: string; name: string; priority: string };

/** One bar per week, coloured by its single phase, with a flag over weeks that hold a race. */
export function SeasonTimeline({ weeks, races, today }: { weeks: SeasonWeek[]; races: Marker[]; today: string }) {
  const byId = new Map(races.map((r) => [r.id, r]));
  const present = [...new Set(weeks.map((w) => w.phase))];
  const label = phaseRuns(weeks).map((r) => `${r.weeks} ${SEASON_PHASE_LABEL[r.phase].toLowerCase()}`).join(", ");
  return (
    <div>
      <div className="flex gap-0.5 pt-4" role="img" aria-label={`Season timeline: ${label}`}>
        {weeks.map((w) => {
          const here = today >= w.weekStart && today <= w.weekEnd;
          const marks = w.raceIds.map((id) => byId.get(id)).filter(Boolean) as Marker[];
          return (
            <div key={w.weekStart} className="relative min-w-0 flex-1">
              <div className={`h-7 rounded-sm ${PHASE_BG[w.phase]} ${here ? "ring-2 ring-zinc-100" : ""}`} />
              {marks.length > 0 && <Flag aria-hidden="true" size={13} strokeWidth={2} className="absolute -top-4 left-1/2 -translate-x-1/2 text-zinc-100" />}
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
        {present.map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${PHASE_BG[p]}`} />
            {SEASON_PHASE_LABEL[p]}
          </li>
        ))}
        {weeks.some((w) => w.raceIds.length) && (
          <li className="flex items-center gap-1">
            <Flag size={12} strokeWidth={2} aria-hidden="true" /> Race
          </li>
        )}
      </ul>
    </div>
  );
}
