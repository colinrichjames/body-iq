import { COLIN_FUEL } from "./fuel-plan";
import type { SeasonBlock, SeasonPrefs } from "./season";
import { emptyTemplate, type DayTemplate, type Slot, type SlotKind, type WeekTemplate } from "./week-template";

/**
 * Colin's season setup: the phase blocks, the three weekly templates (heavy Base, Build/Peak, taper), the work, pool
 * and recovery-day rules, and his fuel setup. Saved to his plan preferences, editable there afterwards.
 */

const s = (kind: SlotKind, extra: Partial<Slot> = {}): Slot => ({ kind, ...extra });

function week(days: Partial<Record<number, [Slot | null, Slot | null]>>): WeekTemplate {
  const t = emptyTemplate();
  for (const [d, [am, pm]] of Object.entries(days) as [string, [Slot | null, Slot | null]][]) t.days[Number(d)] = { am, pm } as DayTemplate;
  return t;
}

const LONG_BIKE = s("bike", { long: true });
const LONG_RUN = s("run", { long: true });

/** Heavy Base: Mon Push, Tue Pull, Wed Legs, Thu Push, Fri Pull. Swims Tue and Thu evenings (gym first), long swim Sunday morning before the long run. */
export const BASE_TEMPLATE = week({
  0: [s("push"), null],
  1: [s("swim"), s("pull")],
  2: [s("bike"), s("legs")],
  3: [s("swim"), s("push")],
  4: [s("pull"), s("run", { easy: true })],
  5: [LONG_BIKE, null],
  6: [s("swim"), LONG_RUN],
});

/** Build and Peak: three maintenance gym days (Mon Push, Wed Legs, Fri Pull). Wednesday's bike is Zone 2 only; quality bike work is inside the Saturday long ride. */
export const BUILD_TEMPLATE = week({
  0: [s("push"), null],
  1: [s("swim"), s("run", { easy: true })],
  2: [s("bike", { easy: true }), s("legs")],
  3: [s("swim"), s("bike", { easy: true })],
  4: [s("pull"), s("run", { easy: true })],
  5: [LONG_BIKE, null],
  6: [s("swim"), LONG_RUN],
});

/** Taper: Monday Push and Friday Pull only, light. Race week drops them. */
export const TAPER_TEMPLATE = BUILD_TEMPLATE;

/** From Jan 4 2027: Base, Build 1, the Alcatraz peak block, recovery, France Build, then peak into a three-week taper. */
export const COLIN_BLOCKS: SeasonBlock[] = [
  { from: "2027-01-04", to: "2027-02-28", phase: "base" },
  { from: "2027-03-01", to: "2027-04-25", phase: "build" },
  { from: "2027-04-26", to: "2027-05-23", phase: "peak" },
  { from: "2027-05-24", to: "2027-05-30", phase: "taper" },
  { from: "2027-05-31", to: "2027-06-06", phase: "race" },
  { from: "2027-06-07", to: "2027-06-20", phase: "recovery" },
  { from: "2027-06-21", to: "2027-08-08", phase: "build" },
  { from: "2027-08-09", to: "2027-08-22", phase: "peak" },
  { from: "2027-08-23", to: "2027-09-05", phase: "taper" },
  { from: "2027-09-06", to: "2027-09-12", phase: "race" },
];

/** The preference changes that make up the setup. Everything else in his preferences is left alone. */
export function colinSetup(): Partial<SeasonPrefs> {
  return {
    blocks: COLIN_BLOCKS,
    template: BASE_TEMPLATE,
    templateBuild: BUILD_TEMPLATE,
    templateTaper: TAPER_TEMPLATE,
    noCardio: [0],
    swimDays: [1, 3, 5, 6],
    afterWork: true,
    longDay: 5,
    poolDays: [1, 3],
    fuel: COLIN_FUEL,
  };
}
