import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type CardPillar = "train" | "fuel" | "recover" | "score";

const LABEL_COLOR: Record<CardPillar, string> = {
  train: "text-train",
  fuel: "text-fuel",
  recover: "text-recover",
  score: "text-zinc-100",
};

/**
 * The one card used for summaries. Anatomy, always the same:
 * header (icon + label in the pillar colour, chevron or timestamp at the right),
 * then EITHER a bold sentence OR a hero value, then an optional chart under a hairline.
 */
export function PillarCard({
  pillar,
  icon: Icon,
  label,
  href,
  stamp,
  sentence,
  hero,
  children,
  ariaLabel,
}: {
  pillar: CardPillar;
  icon: LucideIcon;
  label: string;
  href?: string;
  /** Right-hand timestamp, used instead of the chevron. */
  stamp?: string;
  sentence?: ReactNode;
  hero?: { value: ReactNode; unit?: string; caption?: string };
  /** Chart or extra content, drawn under a hairline. */
  children?: ReactNode;
  ariaLabel?: string;
}) {
  const header = (
    <div className="flex items-center justify-between gap-3">
      <span
        className={`flex items-center gap-2 text-[17px] font-semibold ${LABEL_COLOR[pillar]}`}
      >
        <Icon size={18} strokeWidth={2} aria-hidden="true" />
        {label}
      </span>
      {stamp ? (
        <span className="text-sm text-zinc-500">{stamp}</span>
      ) : href ? (
        <ChevronRight
          size={18}
          strokeWidth={2}
          className="text-zinc-500"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
  const body = (
    <>
      {sentence !== undefined && (
        <p className="mt-3 text-[22px] font-bold leading-snug">{sentence}</p>
      )}
      {hero && (
        <p className="num mt-3 flex items-baseline gap-1.5">
          <span className="display text-[40px] font-bold leading-none">
            {hero.value}
          </span>
          {hero.unit && (
            <span className="text-[17px] font-semibold text-zinc-400">
              {hero.unit}
            </span>
          )}
          {hero.caption && (
            <span className="ml-1 text-sm text-zinc-500">{hero.caption}</span>
          )}
        </p>
      )}
    </>
  );
  return (
    <section
      aria-label={ariaLabel ?? label}
      className="rounded-2xl bg-zinc-900 p-5"
    >
      {href ? (
        <Link href={href} className="block">
          {header}
          {body}
        </Link>
      ) : (
        <>
          {header}
          {body}
        </>
      )}
      {children && (
        <div className="mt-4 border-t border-zinc-800 pt-4">{children}</div>
      )}
    </section>
  );
}
