"use client";

import { useRef, useState, type ReactNode } from "react";

const REVEAL = 96;

/**
 * A row that slides left to uncover an action (a red trash button) behind it.
 * Drag past a third of the way and it stays open; drag right or tap the row to close it.
 * `open` forces it open, so a screen can offer an edit mode without swiping.
 */
export function SwipeRow({ children, action, open = false }: { children: ReactNode; action: ReactNode; open?: boolean }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [latched, setLatched] = useState(false);
  const start = useRef<{ x: number; y: number; base: number } | null>(null);
  const moved = useRef(false);

  const isOpen = open || latched;
  const base = isOpen ? -REVEAL : 0;
  // At rest and open, the row shrinks to make room for the button (so the food's name stays readable) instead of sliding away.
  const x = dragging ? Math.max(-REVEAL - 16, Math.min(0, dx)) : 0;
  const shown = dragging ? x < 0 : isOpen;

  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-y-0 right-0 z-10 flex items-stretch py-1" style={{ width: REVEAL, opacity: shown ? 1 : 0, pointerEvents: shown ? "auto" : "none" }} aria-hidden={!isOpen && x > -8}>
        {action}
      </div>
      <div
        className="relative touch-pan-y"
        style={{ transform: `translateX(${x}px)`, paddingRight: !dragging && isOpen ? REVEAL + 8 : 0, transition: dragging ? "none" : "transform 160ms ease-out, padding 160ms ease-out" }}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY, base };
          moved.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!dragging) {
            if (Math.abs(mx) < 8 || Math.abs(mx) < Math.abs(my)) return;
            setDragging(true);
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          }
          moved.current = true;
          setDx(s.base + mx);
        }}
        onPointerUp={() => {
          const s = start.current;
          start.current = null;
          if (!dragging) {
            if (!open && latched && !moved.current) setLatched(false);
            return;
          }
          setDragging(false);
          setLatched(dx < -REVEAL / 3);
          void s;
        }}
        onPointerCancel={() => {
          start.current = null;
          setDragging(false);
        }}
      >
        {children}
      </div>
    </div>
  );
}
