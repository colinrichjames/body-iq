"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { removeFoodEntry } from "@/app/(app)/nutrition/log/actions";
import { useToast } from "@/components/toast";
import { SwipeRow } from "@/components/swipe-row";
import { EditEntry } from "@/components/edit-entry";
import type { LoggedEntry } from "@/lib/food-entry";

export type MealCardItem = { id: string; name: string; calories: number; /** Everything stored for the entry; lets a tap open it for editing. */ entry?: LoggedEntry };

/** One meal in the Fuel diary. Swipe a food left to remove it, or tap the meal name to show every remove button. */
export function MealCard({ label, icon, calories, logHref, items, day, children }: { label: string; icon: ReactNode; calories: number; logHref: string; items: MealCardItem[]; day: string; children?: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<LoggedEntry | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  /** Removes the food in place (no page change, so the scroll position stays) and shows the Undo banner. */
  function remove(it: MealCardItem) {
    setRemoving(it.id);
    startTransition(async () => {
      const res = await removeFoodEntry(it.id, day);
      setRemoving(null);
      if (res.error) return toast(res.error, "error");
      const params = new URLSearchParams(window.location.search);
      if (res.undo) {
        params.set("undo", res.undo);
        params.set("ul", res.label.slice(0, 80));
      }
      router.replace(`${window.location.pathname}${params.toString() ? `?${params}` : ""}`, { scroll: false });
      router.refresh();
    });
  }
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3" aria-label={label}>
      <div className="flex items-center gap-3">
        <span className="text-emerald-400">{icon}</span>
        {items.length > 0 ? (
          <button type="button" onClick={() => setEditing((v) => !v)} aria-expanded={editing} aria-label={`${label}, ${editing ? "done removing foods" : "remove foods"}`} className="min-w-0 flex-1 text-left">
            <span className="block text-lg font-semibold">{label}</span>
            <span className="block text-xs tabular-nums text-zinc-500">
              {Math.round(calories)} cal &middot; {editing ? "Done" : "Tap to remove foods"}
            </span>
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold">{label}</p>
          </div>
        )}
        <Link href={logHref} className="rounded-full bg-emerald-500/15 px-5 py-2 font-semibold text-emerald-300 active:bg-emerald-500/25">
          Log
        </Link>
      </div>
      {items.length > 0 ? (
        <ul className="mt-2 divide-y divide-zinc-800 border-t border-zinc-800 text-sm">
          {items.map((it) => (
            <li key={it.id}>
              <SwipeRow
                open={editing}
                action={
                  <button type="button" onClick={() => remove(it)} disabled={removing === it.id} aria-label={`Remove ${it.name} from ${label}`} className="flex w-full items-center justify-center rounded-2xl bg-[#c0392b] text-white shadow-md shadow-black/30 active:bg-[#a93226] disabled:opacity-60">
                    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                    </svg>
                  </button>
                }
              >
                <div className="flex justify-between gap-3 py-2">
                  {it.entry ? (
                    <button type="button" onClick={() => setEditingEntry(it.entry!)} aria-label={`Edit ${it.name}`} className="min-w-0 truncate text-left text-zinc-200">
                      {it.name}
                    </button>
                  ) : (
                    <span className="min-w-0 truncate text-zinc-200">{it.name}</span>
                  )}
                  <span className="shrink-0 tabular-nums text-zinc-500">{Math.round(it.calories)}</span>
                </div>
              </SwipeRow>
            </li>
          ))}
        </ul>
      ) : (
        children
      )}
      {editingEntry && <EditEntry key={editingEntry.id} entry={editingEntry} onClose={() => setEditingEntry(null)} />}
    </section>
  );
}
