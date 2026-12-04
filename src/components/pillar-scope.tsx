"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type Pillar = "train" | "fuel" | "recover";

/** Which pillar a path belongs to, so its colour becomes the action colour there. Everything else stays neutral. */
export function pillarFor(pathname: string): Pillar | null {
  if (pathname.startsWith("/workouts/calendar")) return null;
  if (pathname.startsWith("/workouts") || pathname.startsWith("/races"))
    return "train";
  if (pathname.startsWith("/nutrition")) return "fuel";
  if (pathname.startsWith("/recovery")) return "recover";
  return null;
}

/** Sets data-pillar for the screens below it. `display: contents` keeps layout untouched. */
export function PillarScope({ children }: { children: ReactNode }) {
  const pillar = pillarFor(usePathname());
  return (
    <div data-pillar={pillar ?? undefined} className="contents">
      {children}
    </div>
  );
}
