import Link from "next/link";
import type { BodyScan } from "@/lib/types";

function delta(latest: number | null, previous: number | null, digits = 1) {
  if (latest === null || previous === null) return null;
  return Number((latest - previous).toFixed(digits));
}

/** The newest body scan with the change since the one before it. Lives on the profile tab. */
export function LatestScanCard({ latest, previous }: { latest: BodyScan | null; previous: BodyScan | null }) {
  return (
    <section className="rounded-2xl border border-zinc-800 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm text-zinc-400">Latest body scan</h2>
          <Link href="/scans" className="text-sm text-emerald-400">
            {latest ? "All scans" : "Log one"}
          </Link>
        </div>

        {latest ? (
          <>
            <p className="mt-1 text-xs text-zinc-500">
              {new Date(latest.scanned_at).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}{" "}
              &middot; {latest.source}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Metric
                label="Weight"
                value={latest.weight_lb}
                suffix=" lb"
                change={delta(latest.weight_lb, previous?.weight_lb ?? null)}
              />
              <Metric
                label="Body fat"
                value={latest.body_fat_pct}
                suffix="%"
                change={delta(latest.body_fat_pct, previous?.body_fat_pct ?? null)}
                lowerIsBetter
              />
              <Metric
                label="Muscle"
                value={latest.skeletal_muscle_lb}
                suffix=" lb"
                change={delta(latest.skeletal_muscle_lb, previous?.skeletal_muscle_lb ?? null)}
              />
            </div>
            {previous && <p className="mt-3 text-xs text-zinc-500">Change vs. previous scan.</p>}
          </>
        ) : (
          <p className="mt-3 text-sm text-zinc-500">No scans yet. Add your first InBody result to start tracking.</p>
        )}
      </section>
  );
}

function Metric({
  label,
  value,
  suffix,
  change,
  lowerIsBetter = false,
}: {
  label: string;
  value: number | null;
  suffix: string;
  change: number | null;
  lowerIsBetter?: boolean;
}) {
  const good = change === null || change === 0 ? null : lowerIsBetter ? change < 0 : change > 0;
  return (
    <div>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value === null ? "--" : `${value}${suffix}`}</p>
      {change !== null && change !== 0 && (
        <p className={`text-xs tabular-nums ${label === "Weight" ? "text-zinc-400" : good ? "text-emerald-400" : "text-amber-400"}`}>
          {change > 0 ? "+" : ""}
          {change}
        </p>
      )}
    </div>
  );
}
