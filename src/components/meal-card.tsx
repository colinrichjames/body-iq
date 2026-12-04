"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { deleteFoodEntry } from "@/app/(app)/nutrition/log/actions";
import { SwipeRow } from "@/components/swipe-row";

export type MealCardItem = { id: string; name: string; calories: number };

/** One meal in the Fuel diary. Swipe a food left to remove it, or tap the meal name to show every remove button. */
export function MealCard({ label, icon, calories, logHref, items, day, children }: { label: string; icon: ReactNode; calories: number; logHref: string; items: MealCardItem[]; day: string; children?: ReactNode }) {
  const [editing, setEditing] = useState(false);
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
                  <form action={deleteFoodEntry} className="flex w-full">
                    <input type="hidden" name="id" value={it.id} />
                    <input type="hidden" name="day" value={day} />
                    <input type="hidden" name="back" value="fuel" />
                    <button type="submit" aria-label={`Remove ${it.name} from ${label}`} className="flex w-full items-center justify-center bg-red-600 text-white active:bg-red-700">
                      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                      </svg>
                    </button>
                  </form>
                }
              >
                <div className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 truncate text-zinc-200">{it.name}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">{Math.round(it.calories)}</span>
                </div>
              </SwipeRow>
            </li>
          ))}
        </ul>
      ) : (
        children
      )}
    </section>
  );
}
