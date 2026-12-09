/**
 * The weekly template: the default shape of every week. Each weekday has an AM and a PM slot; the generator fills
 * the slots to the season plan's targets. Blackouts mark half-days the user can't train (work), and nothing is ever
 * scheduled into one. Pure data and parsing: no generation logic lives here.
 */

export const SLOT_KINDS = ["push", "pull", "legs", "full", "swim", "bike", "run", "brick", "hyrox", "custom"] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];
export const SLOT_LABEL: Record<SlotKind, string> = { push: "Push", pull: "Pull", legs: "Legs", full: "Full body", swim: "Swim", bike: "Bike", run: "Run", brick: "Brick", hyrox: "HYROX stations", custom: "Custom" };

/** `long` marks the day's bike, run or HYROX slot as the week's long session. */
export type Slot = { kind: SlotKind; long?: boolean; label?: string; /** A bike, run or swim that is always easy, never the week's quality session. */ easy?: boolean };
export type Half = "am" | "pm";
export type DayTemplate = { am: Slot | null; pm: Slot | null };
export type WeekTemplate = { days: DayTemplate[]; blackout: { am: boolean; pm: boolean }[] };

export const HALVES: Half[] = ["am", "pm"];
export const emptyTemplate = (): WeekTemplate => ({ days: Array.from({ length: 7 }, () => ({ am: null, pm: null })), blackout: Array.from({ length: 7 }, () => ({ am: false, pm: false })) });

/** Mon Push, Tue Pull, Wed Legs, Thu Push, Fri Pull. Endurance slots are left empty for the user to place. */
export function pplPreset(): WeekTemplate {
  const t = emptyTemplate();
  (["push", "pull", "legs", "push", "pull"] as const).forEach((kind, dow) => {
    t.days[dow].am = { kind };
  });
  return t;
}

const isKind = (v: unknown): v is SlotKind => typeof v === "string" && (SLOT_KINDS as readonly string[]).includes(v);

function slotOf(v: unknown): Slot | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isKind(o.kind)) return null;
  const long = o.long === true && ["bike", "run", "hyrox"].includes(o.kind);
  const label = typeof o.label === "string" && o.kind === "custom" ? o.label.trim().slice(0, 40) : "";
  const easy = o.easy === true && ["bike", "run", "swim"].includes(o.kind) && !long;
  return { kind: o.kind, ...(long ? { long: true } : {}), ...(easy ? { easy: true } : {}), ...(label ? { label } : {}) };
}

/** Reads a stored template. Returns null when there is none or it holds no sessions. */
export function sanitizeTemplate(input: unknown): WeekTemplate | null {
  if (!input || typeof input !== "object") return null;
  const o = input as { days?: unknown; blackout?: unknown };
  const days = Array.isArray(o.days) ? o.days : [];
  const bo = Array.isArray(o.blackout) ? o.blackout : [];
  const t = emptyTemplate();
  for (let d = 0; d < 7; d++) {
    const day = (days[d] ?? {}) as Record<string, unknown>;
    t.days[d] = { am: slotOf(day.am), pm: slotOf(day.pm) };
    const b = (bo[d] ?? {}) as Record<string, unknown>;
    t.blackout[d] = { am: b.am === true, pm: b.pm === true };
  }
  return t.days.some((d) => d.am || d.pm) ? t : null;
}

/** Reads the template editor form: `slot_<day>_<am|pm>`, `long_<day>_<am|pm>`, `custom_<day>_<am|pm>`, `blackout_<day>_<am|pm>`. */
export function templateFromForm(fd: FormData): WeekTemplate | null {
  const t = emptyTemplate();
  for (let d = 0; d < 7; d++) {
    for (const h of HALVES) {
      const kind = fd.get(`slot_${d}_${h}`);
      t.days[d][h] = isKind(kind) ? slotOf({ kind, long: fd.get(`long_${d}_${h}`) === "on", label: fd.get(`custom_${d}_${h}`) }) : null;
      t.blackout[d][h] = fd.get(`blackout_${d}_${h}`) === "on";
    }
  }
  return t.days.some((d) => d.am || d.pm) ? t : null;
}

/** A blackout half-day can't hold a session. Returns the half a slot may use: its own, else the other half of the day if free. */
export function usableHalf(t: WeekTemplate, dow: number, half: Half): Half | null {
  if (!t.blackout[dow].am || !t.blackout[dow].pm) {
    if (!t.blackout[dow][half]) return half;
    const other: Half = half === "am" ? "pm" : "am";
    return !t.blackout[dow][other] && !t.days[dow][other] ? other : null;
  }
  return null;
}

export const templateSlotCount = (t: WeekTemplate) => t.days.reduce((n, d) => n + (d.am ? 1 : 0) + (d.pm ? 1 : 0), 0);
