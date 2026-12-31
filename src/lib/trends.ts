import type { HealthDay } from "./types";

/** 7-day and 28-day trends in plain language. Deterministic; days without a value are left out of the average. */

export type Pt = { day: string; v: number };
export type Trend = { key: string; label: string; unit: string; last7: number | null; prior: number | null; delta: number | null };

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

/** Last 7 days against the 21 before them. `today` is the newest day; points can be in any order. */
export function trendOf(key: string, label: string, unit: string, pts: Pt[], today: string, days = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)): Trend {
  const age = (p: Pt) => days(today, p.day);
  const last = pts.filter((p) => age(p) >= 0 && age(p) < 7).map((p) => p.v);
  const prior = pts.filter((p) => age(p) >= 7 && age(p) < 28).map((p) => p.v);
  const a = avg(last);
  const b = avg(prior);
  return { key, label, unit, last7: r1(a), prior: r1(b), delta: a !== null && b !== null ? r1(a - b) : null };
}

export function healthTrends(rows: HealthDay[], weights: Pt[], today: string): Trend[] {
  const pick = (f: (r: HealthDay) => number | null | undefined): Pt[] => rows.flatMap((r) => (f(r) === null || f(r) === undefined ? [] : [{ day: r.day, v: Number(f(r)) }]));
  return [
    trendOf("sleep", "Sleep", "h", pick((r) => (r.sleep_seconds === null ? null : r.sleep_seconds / 3600)), today),
    trendOf("rhr", "Resting HR", "bpm", pick((r) => r.resting_hr), today),
    trendOf("hrv", "HRV", "ms", pick((r) => r.hrv_ms), today),
    trendOf("weight", "Weight", "lb", weights, today),
    trendOf("soreness", "Soreness", "/5", pick((r) => r.soreness), today),
    trendOf("stress", "Stress", "/5", pick((r) => r.stress_felt), today),
  ];
}

/** Average of a metric per training phase, for the days that have data. */
export function byPhase(pts: Pt[], phaseOf: (day: string) => string | null): { phase: string; avg: number; days: number }[] {
  const m = new Map<string, number[]>();
  for (const p of pts) {
    const ph = phaseOf(p.day);
    if (!ph) continue;
    m.set(ph, [...(m.get(ph) ?? []), p.v]);
  }
  return [...m.entries()].map(([phase, v]) => ({ phase, avg: r1(avg(v))!, days: v.length }));
}

export type LoadTrend = { last7Min: number; avg28Min: number; pctVsAvg: number | null; rampFlag: boolean };

/** Completed training minutes this week against the weekly average of the three weeks before. A jump over 30% is flagged. */
export function loadTrend(done: { day: string; min: number }[], today: string, days = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)): LoadTrend {
  const sum = (lo: number, hi: number) => done.filter((d) => days(today, d.day) >= lo && days(today, d.day) < hi).reduce((n, d) => n + d.min, 0);
  const last7 = sum(0, 7);
  const prior = sum(7, 28) / 3;
  const pct = prior > 0 ? Math.round(((last7 - prior) / prior) * 100) : null;
  return { last7Min: last7, avg28Min: Math.round(prior), pctVsAvg: pct, rampFlag: pct !== null && pct > 30 && last7 >= 180 };
}

/** Plain-language lines for the trends that moved enough to matter. Never more than five. */
export function highlights(trends: Trend[], load: LoadTrend | null): string[] {
  const out: string[] = [];
  const t = (k: string) => trends.find((x) => x.key === k);
  const sleep = t("sleep");
  if (sleep?.delta !== null && sleep?.delta !== undefined && sleep.delta <= -0.5) out.push(`Sleep is down ${Math.abs(sleep.delta)} h a night on your 4-week average (${sleep.last7} h).`);
  if (sleep?.delta !== null && sleep?.delta !== undefined && sleep.delta >= 0.5) out.push(`Sleep is up ${sleep.delta} h a night. Good.`);
  const rhr = t("rhr");
  if (rhr?.delta !== null && rhr?.delta !== undefined && rhr.delta >= 3) out.push(`Resting HR is ${rhr.delta} bpm above your 4-week average. Watch for fatigue or illness.`);
  const hrv = t("hrv");
  if (hrv?.prior && hrv.delta !== null && hrv.delta !== undefined && hrv.delta / hrv.prior <= -0.08) out.push(`HRV is ${Math.round((-hrv.delta / hrv.prior) * 100)}% below your 4-week average.`);
  const w = t("weight");
  if (w?.delta !== null && w?.delta !== undefined && Math.abs(w.delta) >= 1.5) out.push(`Weight is ${w.delta < 0 ? "down" : "up"} ${Math.abs(w.delta)} lb on your 4-week average.`);
  const so = t("soreness");
  if (so?.last7 !== null && so?.last7 !== undefined && so.last7 >= 3.5) out.push(`Soreness is averaging ${so.last7} out of 5 this week.`);
  if (load?.rampFlag) out.push(`Training load is up ${load.pctVsAvg}% on your weekly average. Big jumps are where injuries start.`);
  return out.slice(0, 5);
}
