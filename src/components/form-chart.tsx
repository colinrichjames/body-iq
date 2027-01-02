import { SHADED, type Band, type FormDay } from "@/lib/form";

export type RaceMark = { date: string; name: string; priority: "A" | "B" | "C" };

const W = 340;
const PAD = 6;

/**
 * Two panels on one timeline: fitness and fatigue on top, form underneath around a zero line. Taper and recovery
 * weeks are shaded, races are marked with their priority, and the part after today is dashed (projected from the plan).
 */
export function FormChart({ series, today, bands, races }: { series: FormDay[]; today: string; bands: Band[]; races: RaceMark[] }) {
  if (series.length < 2) return null;
  const first = series[0].day;
  const last = series[series.length - 1].day;
  const n = series.length;
  const x = (i: number) => PAD + (i / (n - 1)) * (W - PAD * 2);
  const idx = (day: string) => series.findIndex((s) => s.day >= day);
  const topH = 90;
  const botH = 60;
  const hi = Math.max(1, ...series.flatMap((s) => [s.ctl, s.atl]));
  const yTop = (v: number) => 8 + (1 - v / hi) * (topH - 16);
  const fMax = Math.max(5, ...series.map((s) => Math.abs(s.tsb)));
  const yBot = (v: number) => topH + 14 + botH / 2 - (v / fMax) * (botH / 2 - 6);
  const H = topH + botH + 28;

  const path = (key: "ctl" | "atl" | "tsb", y: (v: number) => number, from: number, to: number) => series.slice(from, to).map((s, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)},${y(s[key]).toFixed(1)}`).join("");
  const ti = series.findIndex((s) => s.projected);
  const split = ti === -1 ? n : Math.max(1, ti);
  const lines = (key: "ctl" | "atl" | "tsb", y: (v: number) => number, stroke: string, width: number) => (
    <>
      <path d={path(key, y, 0, split)} fill="none" stroke={stroke} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      {split < n && <path d={path(key, y, split - 1, n)} fill="none" stroke={stroke} strokeWidth={width} strokeDasharray="3 3" strokeLinecap="round" opacity={0.7} />}
    </>
  );
  const ti0 = idx(today);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fitness, fatigue and form over time" className="w-full">
      {bands
        .filter((b) => SHADED.has(b.phase) && b.to >= first && b.from <= last)
        .map((b) => {
          const a = Math.max(0, idx(b.from < first ? first : b.from));
          const z = Math.min(n - 1, idx(b.to > last ? last : b.to));
          return <rect key={`${b.from}-${b.phase}`} x={x(a)} y={4} width={Math.max(2, x(z) - x(a))} height={H - 22} className="fill-zinc-700" opacity={0.35} />;
        })}
      <line x1={PAD} x2={W - PAD} y1={yBot(0)} y2={yBot(0)} className="stroke-zinc-700" strokeDasharray="2 3" />
      {lines("ctl", yTop, "var(--train)", 2.2)}
      {lines("atl", yTop, "#98989F", 1.6)}
      {lines("tsb", yBot, "var(--recover)", 2)}
      {ti0 >= 0 && <line x1={x(ti0)} x2={x(ti0)} y1={4} y2={H - 18} className="stroke-zinc-500" strokeWidth={1} />}
      {races
        .filter((r) => r.date >= first && r.date <= last)
        .map((r) => (
          <g key={r.date + r.name}>
            <line x1={x(idx(r.date))} x2={x(idx(r.date))} y1={4} y2={H - 18} className="stroke-zinc-100" strokeWidth={1} strokeDasharray="1 2" />
            <text x={x(idx(r.date))} y={H - 6} textAnchor="middle" className="fill-zinc-300" fontSize="9">
              {r.priority} · {r.name.length > 14 ? `${r.name.slice(0, 13)}…` : r.name}
            </text>
          </g>
        ))}
    </svg>
  );
}
