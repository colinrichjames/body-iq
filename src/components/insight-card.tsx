import Link from "next/link";
import type { ReactNode } from "react";
import { card } from "@/components/ui";
import type { CardPillar } from "@/components/pillar-card";

const LABEL_COLOR: Record<CardPillar, string> = { train: "text-train", fuel: "text-fuel", recover: "text-recover", score: "text-zinc-100" };

/**
 * The headline-first card: one plain sentence, then the number or chart, then "Why / sources" folded away, then the one
 * action the insight implies. No chart without a takeaway: `headline` is required.
 */
export function InsightCard({
  pillar,
  label,
  headline,
  children,
  why,
  sources,
  confidence,
  action,
}: {
  pillar: CardPillar;
  label: string;
  headline: string;
  children?: ReactNode;
  why?: ReactNode;
  sources?: string[];
  confidence?: { level: "low" | "medium" | "high"; reason: string };
  action?: { label: string; href: string };
}) {
  return (
    <section className={card} aria-label={label}>
      <p className={`text-[17px] font-semibold ${LABEL_COLOR[pillar]}`}>{label}</p>
      <h2 className="mt-1 text-[22px] font-bold leading-snug text-zinc-100">{headline}</h2>
      {children && <div className="mt-4">{children}</div>}
      {(why || sources?.length || confidence) && (
        <details className="mt-4 border-t border-zinc-800 pt-3">
          <summary className="cursor-pointer text-sm text-zinc-400">
            Why and sources{confidence ? ` · ${confidence.level} confidence` : ""}
          </summary>
          <div className="mt-2 space-y-2 text-sm text-zinc-400">
            {why && <div>{why}</div>}
            {confidence && <p>Confidence {confidence.level}: {confidence.reason}</p>}
            {sources && sources.length > 0 && <p>Sources: {sources.join(", ")}.</p>}
          </div>
        </details>
      )}
      {action && (
        <Link href={action.href} className="mt-4 inline-block text-sm text-link">
          {action.label}
        </Link>
      )}
    </section>
  );
}
