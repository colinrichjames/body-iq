"use client";

import { useState } from "react";
import { ActionCardView } from "../coach/chat";
import type { ActionCard } from "@/lib/coach-chat";

/** Weather swap proposals from Swole Mate. Confirm moves the session; Dismiss leaves the plan as it is. */
export function WeatherCards({ cards }: { cards: ActionCard[] }) {
  const [list, setList] = useState(cards);
  return (
    <section aria-label="Weather check" className="mt-6 rounded-2xl bg-zinc-900 p-5">
      <h2 className="text-[17px] font-semibold">Weather check</h2>
      <p className="mt-1 text-sm text-zinc-400">Swole Mate checked the forecast for your outdoor sessions. Nothing moves unless you confirm.</p>
      {list.map((c, i) => (
        <ActionCardView key={c.id} card={c} onChange={(n) => setList((cur) => cur.map((x, j) => (j === i ? n : x)))} />
      ))}
    </section>
  );
}
