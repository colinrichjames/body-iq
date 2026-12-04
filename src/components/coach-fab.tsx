"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const WORKOUT_PAGE = /^\/workouts\/([0-9a-f-]{36})\/?$/i;

/**
 * A floating "Ask coach" button at the bottom right of every screen. On a workout page it opens the coach with that
 * session as context. Hidden on the coach screen itself and in the workout player, where it would cover the buttons.
 */
export function CoachFab() {
  const pathname = usePathname();
  if (pathname === "/coach" || pathname.startsWith("/coach/") || /^\/workouts\/[^/]+\/start/.test(pathname) || pathname === "/nutrition/add") return null;
  // The Fuel tab has its own round + button in this corner, so the coach button sits above it.
  const raised = pathname === "/nutrition";
  const id = WORKOUT_PAGE.exec(pathname)?.[1];
  return (
    <div className={`pointer-events-none fixed inset-x-0 ${raised ? "bottom-[calc(10.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(6.5rem+env(safe-area-inset-bottom))]"} z-20`}>
      <div className="mx-auto flex max-w-md md:max-w-2xl lg:max-w-4xl justify-end px-4">
        <Link
          href={id ? `/coach?w=${id}` : "/coach"}
          aria-label="Ask coach"
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg shadow-black/60 active:bg-emerald-400"
        >
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5Z" />
            <path d="M8.5 8.5h7M8.5 11.5h4" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
