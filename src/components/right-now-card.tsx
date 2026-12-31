import Link from "next/link";
import type { RNCard } from "@/lib/right-now";

const ACCENT: Record<RNCard["kind"], string> = { during: "text-train", pre: "text-train", post: "text-recover", race: "text-zinc-100", morning: "text-zinc-100", meal: "text-fuel", evening: "text-recover", rest: "text-recover", next: "text-train", done: "text-fuel", missing: "text-zinc-100" };

/** The single "right now" card at the top of Home. */
export function RightNowCard({ card }: { card: RNCard }) {
  const [primary, ...rest] = card.actions;
  return (
    <section aria-label="Right now" className="mt-4 rounded-3xl bg-zinc-900 p-5">
      <p className={`text-xs font-semibold uppercase tracking-wider ${ACCENT[card.kind]}`}>Right now</p>
      <h2 className="mt-1 text-[22px] font-bold leading-tight">{card.title}</h2>
      <ul className="mt-2 space-y-1 text-[15px] text-zinc-300">
        {card.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {primary && (
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <Link href={primary.href} className="rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-ink active:opacity-80">{primary.label}</Link>
          {rest.map((a) => (
            <Link key={a.label} href={a.href} className="text-sm text-link">{a.label}</Link>
          ))}
        </div>
      )}
    </section>
  );
}
