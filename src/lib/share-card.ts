import { formatDay } from "./dates";
import { dowName, timeLabel, toMin } from "./day-plan";

/**
 * A shareable day or week. Built once, on the server, with every private field filtered out by the options. The
 * public page only ever sees this snapshot, so a switch that is off cannot leak through it.
 */

export type ShareOptions = { weight: boolean; bodyFat: boolean; food: boolean; pantry: boolean; grocery: boolean; work: boolean };
export const NO_OPTIONS: ShareOptions = { weight: false, bodyFat: false, food: false, pantry: false, grocery: false, work: false };
export const OPTION_LABEL: Record<keyof ShareOptions, string> = { weight: "Weight", bodyFat: "Body fat", food: "Meals and calorie targets", pantry: "Pantry foods around sessions", grocery: "Grocery list", work: "Where I work (WFH, office)" };

export function sanitizeOptions(raw: unknown): ShareOptions {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { weight: o.weight === true, bodyFat: o.bodyFat === true, food: o.food === true, pantry: o.pantry === true, grocery: o.grocery === true, work: o.work === true };
}

export type CardSession = { title: string; sport: string; minutes: number | null; start: string | null; status: string; distanceKm: number | null };
export type CardDay = {
  date: string;
  sessions: CardSession[];
  work?: string;
  food?: { calories: number | null; protein: number | null; carbs: number | null; fat: number | null; meals: { meal: string; name: string }[] };
  pantry?: string[];
};
export type Card = { kind: "day" | "week"; title: string; days: CardDay[]; weight?: { lb: number | null; bodyFatPct: number | null }; grocery?: string[]; updated: string };

export type CardInput = {
  kind: "day" | "week";
  anchor: string;
  days: string[];
  updated: string;
  sessions: Record<string, CardSession[]>;
  work: Record<string, string | null>;
  food: Record<string, { calories: number | null; protein: number | null; carbs: number | null; fat: number | null; meals: { meal: string; name: string }[] }>;
  pantry: Record<string, string[]>;
  grocery: string[];
  weightLb: number | null;
  bodyFatPct: number | null;
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 120);

/** Builds the snapshot. With no options on, it holds training only: titles, sports, times and durations. */
export function buildCard(i: CardInput, opts: ShareOptions): Card {
  const days: CardDay[] = i.days.map((d) => {
    const day: CardDay = { date: d, sessions: (i.sessions[d] ?? []).filter((s) => s.status !== "skipped").map((s) => ({ title: clean(s.title), sport: s.sport, minutes: s.minutes, start: s.start, status: s.status === "completed" ? "completed" : "planned", distanceKm: s.distanceKm })) };
    if (opts.work && i.work[d]) day.work = i.work[d]!;
    if (opts.food && i.food[d]) day.food = { ...i.food[d], meals: i.food[d].meals.map((m) => ({ meal: m.meal, name: clean(m.name) })) };
    if (opts.pantry && i.pantry[d]?.length) day.pantry = i.pantry[d].map(clean);
    return day;
  });
  const card: Card = { kind: i.kind, title: i.kind === "day" ? formatDay(i.anchor, { weekday: true }) : `Week of ${formatDay(i.days[0], { weekday: false })}`, days, updated: i.updated };
  if ((opts.weight && i.weightLb !== null) || (opts.bodyFat && i.bodyFatPct !== null)) card.weight = { lb: opts.weight ? i.weightLb : null, bodyFatPct: opts.bodyFat ? i.bodyFatPct : null };
  if (opts.grocery && i.grocery.length) card.grocery = i.grocery.slice(0, 60).map(clean);
  return card;
}

const sessionLine = (s: CardSession) => `${s.start ? `${timeLabel(toMin(s.start))} ` : ""}${s.title}${s.minutes ? `, ${s.minutes} min` : ""}${s.status === "completed" ? " (done)" : ""}`;

/** The same card as plain text for a message. */
export function cardText(c: Card, link?: string): string {
  const out: string[] = [c.title];
  for (const d of c.days) {
    const head = c.kind === "week" ? `${dowName(d.date)} ${formatDay(d.date, { weekday: false })}${d.work ? ` (${d.work})` : ""}` : d.work ? `Work: ${d.work}` : "";
    const lines = d.sessions.map((s) => `- ${sessionLine(s)}`);
    if (c.kind === "week") out.push("", head, ...(lines.length ? lines : ["- Rest"]));
    else out.push(...(head ? ["", head] : []), "", ...(lines.length ? lines : ["Rest day"]));
    if (d.food) {
      const f = d.food;
      const t = [f.calories !== null ? `${f.calories} cal` : null, f.protein !== null ? `${f.protein} g protein` : null, f.carbs !== null ? `${f.carbs} g carbs` : null, f.fat !== null ? `${f.fat} g fat` : null].filter(Boolean).join(", ");
      if (t) out.push(`  Target: ${t}`);
      for (const m of f.meals) out.push(`  ${m.meal}: ${m.name}`);
    }
    if (d.pantry?.length) out.push(`  Fuel: ${d.pantry.join("; ")}`);
  }
  if (c.weight) out.push("", [c.weight.lb !== null ? `Weight ${c.weight.lb} lb` : null, c.weight.bodyFatPct !== null ? `Body fat ${c.weight.bodyFatPct}%` : null].filter(Boolean).join(", "));
  if (c.grocery?.length) out.push("", "Grocery list:", ...c.grocery.map((g) => `- ${g}`));
  if (link) out.push("", link);
  return out.join("\n");
}

/** Public-page validation: anything not shaped like a card is ignored rather than rendered. */
export function isCard(v: unknown): v is Card {
  const c = v as Card | null;
  return !!c && typeof c === "object" && (c.kind === "day" || c.kind === "week") && typeof c.title === "string" && Array.isArray(c.days) && c.days.every((d) => d && typeof d.date === "string" && Array.isArray(d.sessions));
}
