/** How a workout felt, shown as Lucide faces on the recap screen. 5 = great, 1 = awful. */
export const FEELS = [
  { n: 5, icon: "Laugh", label: "Great" },
  { n: 4, icon: "Smile", label: "Good" },
  { n: 3, icon: "Meh", label: "Okay" },
  { n: 2, icon: "Frown", label: "Rough" },
  { n: 1, icon: "Annoyed", label: "Awful" },
] as const;

export function feelOf(n: number | null | undefined) {
  return FEELS.find((f) => f.n === n) ?? null;
}
