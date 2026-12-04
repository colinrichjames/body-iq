"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Apple, CalendarDays, Dumbbell, House, User, type LucideIcon } from "lucide-react";

type Item = { href: string; label: string; icon: ReactNode; /** Extra path prefixes this tab owns. */ owns?: string[]; /** Paths under href that belong to another tab. */ except?: string[] };

const icon = (I: LucideIcon) => <I size={20} strokeWidth={1.75} aria-hidden="true" />;

export const NAV_ITEMS: Item[] = [
  { href: "/dashboard", label: "Home", owns: ["/coach"], icon: icon(House) },
  { href: "/workouts", label: "Train", icon: icon(Dumbbell), except: ["/workouts/calendar"] },
  { href: "/workouts/calendar", label: "Calendar", icon: icon(CalendarDays) },
  { href: "/nutrition", label: "Fuel", icon: icon(Apple) },
  { href: "/profile", label: "Profile", owns: ["/races", "/scans", "/settings", "/connect"], icon: icon(User) },
];

export function isActive(item: Pick<Item, "href" | "except" | "owns">, pathname: string): boolean {
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  if (item.except?.some(under)) return false;
  return under(item.href) || (item.owns?.some(under) ?? false);
}

/** The icon, swapped for a spinner while the tapped tab is loading. */
function Icon({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" /> : <>{children}</>;
}

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <ul className="pointer-events-auto mx-auto flex max-w-md gap-1 rounded-full border border-zinc-700 bg-zinc-900 p-1.5 md:max-w-xl">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item, pathname);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 rounded-full px-1 py-2 ${active ? "bg-zinc-800 text-emerald-400" : "text-zinc-400 active:bg-zinc-800"}`}
              >
                <Icon>{item.icon}</Icon>
                <span className={`text-xs leading-none ${active ? "font-semibold" : "font-medium"}`}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
