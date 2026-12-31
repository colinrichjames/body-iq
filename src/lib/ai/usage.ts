export type UsageRow = { feature: string; model: string; ok: boolean; input_tokens: number; output_tokens: number };
export type UsageLine = { feature: string; model: string; calls: number; failed: number; input: number; output: number };

/** Calls and tokens per feature and model. */
export function summarizeUsage(rows: UsageRow[]): UsageLine[] {
  const m = new Map<string, UsageLine>();
  for (const r of rows) {
    const k = `${r.feature}|${r.model}`;
    const l = m.get(k) ?? { feature: r.feature, model: r.model, calls: 0, failed: 0, input: 0, output: 0 };
    l.calls++;
    if (!r.ok) l.failed++;
    l.input += r.input_tokens;
    l.output += r.output_tokens;
    m.set(k, l);
  }
  return [...m.values()].sort((a, b) => b.calls - a.calls || a.feature.localeCompare(b.feature));
}

export const daysAgoIso = (n: number, now = Date.now()) => new Date(now - n * 86_400_000).toISOString();
