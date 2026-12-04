/** How a workout felt, shown as faces on the recap screen. 5 = great, 1 = awful. */
export const FEELS = [
  { n: 5, face: "\u{1F604}", label: "Great" },
  { n: 4, face: "\u{1F642}", label: "Good" },
  { n: 3, face: "\u{1F610}", label: "Okay" },
  { n: 2, face: "\u{1F641}", label: "Rough" },
  { n: 1, face: "\u{1F623}", label: "Awful" },
] as const;

export function feelOf(n: number | null | undefined) {
  return FEELS.find((f) => f.n === n) ?? null;
}
