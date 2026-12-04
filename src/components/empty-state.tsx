import Link from "next/link";
import { btnGhost } from "./ui";

/** Nothing here yet: one plain sentence and one action. See DESIGN.md. */
export function EmptyState({ text, action }: { text: string; action?: { label: string; href: string } }) {
  return (
    <div className="border-y border-zinc-800 py-6">
      <p className="text-zinc-300">{text}</p>
      {action && (
        <Link href={action.href} className={`${btnGhost} mt-4 inline-block`}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
