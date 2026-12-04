"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Spinner } from "@/components/submit-button";

/**
 * Submit button for the Quick add form. When the chosen date already has a quick add it asks first
 * ("Replace today's quick add of 300 cal?"), because saving replaces it.
 */
export function QuickAddSubmit({ existing, className }: { /** Calories of the existing quick add, by date. */ existing: Record<string, number>; className?: string }) {
  const { pending } = useFormStatus();
  const [ask, setAsk] = useState<{ day: string; cal: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!ask) return;
    cancel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAsk(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ask]);

  function onClick() {
    const form = trigger.current?.form;
    if (!form) return;
    if (!form.reportValidity()) return;
    const day = String(new FormData(form).get("day") ?? "");
    const cal = existing[day];
    if (cal !== undefined) return setAsk({ day, cal });
    form.requestSubmit();
  }

  return (
    <>
      <button type="button" ref={trigger} onClick={onClick} disabled={pending} aria-busy={pending} className={`${className ?? ""} disabled:opacity-60`}>
        {pending ? (
          <span className="inline-flex items-center justify-center gap-2">
            <Spinner />
            Saving...
          </span>
        ) : (
          "Add to food log"
        )}
      </button>
      {ask && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setAsk(null)}>
          <div role="alertdialog" aria-modal="true" aria-label="Please confirm" className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-zinc-100">Replace {ask.day}&apos;s quick add of {Math.round(ask.cal)} cal?</p>
            <p className="mt-1 text-sm text-zinc-500">The old quick add is overwritten. Foods you logged that day stay.</p>
            <div className="mt-5 flex gap-3">
              <button ref={cancel} type="button" className="flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-zinc-200 active:bg-zinc-800" onClick={() => setAsk(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="flex-1 rounded-xl bg-emerald-500 px-4 py-3 font-medium text-zinc-950 active:bg-emerald-400"
                onClick={() => {
                  setAsk(null);
                  trigger.current?.form?.requestSubmit();
                }}
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
