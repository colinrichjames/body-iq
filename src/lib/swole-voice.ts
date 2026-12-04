/** Brand phrases (see DESIGN.md, Brand voice). One joke per screen; numbers are never part of the joke. */

const GREETINGS = ["Ready to get swole?", "Today's swole, at a glance.", "Train, fuel and recover. One score."];

/** A stable greeting for the day, so server and client render the same line. */
export function greeting(today: string): string {
  const n = Number(today.replace(/-/g, "")) || 0;
  return GREETINGS[n % GREETINGS.length];
}

export const SWOLE = {
  streak: (days: number) => `${days}-day swole streak`,
  noFood: "Nothing logged. Swole can't run on empty.",
  noRace: "No race on the calendar. Swole loves a deadline.",
  recoveryHeader: "Recovery is how you get swole.",
  restLine: "Swole is built between sets too.",
  finished: "Swole secured.",
} as const;
