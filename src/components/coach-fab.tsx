"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { DEFAULT_COACH_AVATAR, DEFAULT_COACH_NAME, type CoachPersona } from "@/lib/coach-persona";
import { CoachAvatar } from "./coach-avatar";

// The chat is only downloaded the first time the button is tapped.
const CoachChat = dynamic(() => import("@/app/(app)/coach/chat").then((m) => m.CoachChat), { ssr: false });

const WORKOUT_PAGE = /^\/workouts\/([0-9a-f-]{36})\/?$/i;

/**
 * A floating Swole Mate button at the bottom right of every screen. Tapping it opens the chat in a panel over the
 * current screen, so you can ask or add something without leaving the page. The conversation is the same one as the
 * full Coach screen (it is kept on this device). On a workout page the chat gets that session as context. Hidden on
 * the Coach screen itself and in the workout player and food search, where it would cover the buttons.
 */
export function CoachFab({ persona = { name: DEFAULT_COACH_NAME, avatar: DEFAULT_COACH_AVATAR }, firstName = null }: { persona?: CoachPersona; firstName?: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const hidden = pathname === "/coach" || pathname.startsWith("/coach/") || /^\/workouts\/[^/]+\/start/.test(pathname) || pathname === "/nutrition/add";

  // Leaving the screen (a link in an answer, the nav bar) closes the panel; Escape closes it too.
  useEffect(() => {
    queueMicrotask(() => setOpen(false));
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (hidden) return null;
  const id = WORKOUT_PAGE.exec(pathname)?.[1];
  return (
    <>
      {everOpened && (
        <div
          role="dialog"
          aria-label={`${persona.name} chat`}
          hidden={!open}
          className="fixed inset-x-3 bottom-[calc(10.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex h-[min(34rem,calc(100dvh-13.5rem))] max-w-md flex-col rounded-2xl border border-zinc-700 bg-zinc-950 p-3 shadow-xl md:inset-x-auto md:right-6 md:mx-0 md:w-[26rem]"
        >
          <div className="mb-2 flex shrink-0 items-center gap-2">
            <CoachAvatar name={persona.name} avatar={persona.avatar} size={28} />
            <p className="flex-1 text-sm font-medium text-zinc-100">{persona.name}</p>
            <Link href={id ? `/coach?w=${id}` : "/coach"} className="text-xs text-zinc-400 underline">
              Full screen
            </Link>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-lg px-2 py-1 text-zinc-400 active:bg-zinc-800">
              &times;
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <CoachChat compact persona={persona} firstName={firstName} workoutId={id} />
          </div>
        </div>
      )}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20">
        {/* On wide screens it sits in the page margin, not over the content column. */}
        <div className="mx-auto flex max-w-md justify-end px-4 md:max-w-none md:px-6">
          <button
            type="button"
            aria-label={`Ask ${persona.name}`}
            aria-expanded={open}
            onClick={() => {
              setEverOpened(true);
              setOpen((v) => !v);
            }}
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 ring-2 ring-emerald-500 text-ink active:bg-zinc-800"
          >
            {open ? <span className="text-2xl leading-none text-zinc-300">&times;</span> : <CoachAvatar name={persona.name} avatar={persona.avatar} size={34} />}
          </button>
        </div>
      </div>
    </>
  );
}
