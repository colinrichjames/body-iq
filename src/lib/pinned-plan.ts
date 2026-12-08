import type { Discipline, PinnedSession } from "./template-fill";
import type { Exercise } from "./types";

/**
 * The text form of a pinned plan, so a plan can be typed on a phone: sessions are separated by a blank line. The first
 * line is the title (add " | 60" for minutes). Strength sessions then list one exercise a line ("Bench press 4x8 @ 135");
 * for other sports the remaining lines are the session's instructions.
 */
export function parsePinned(discipline: Discipline | string, text: string): PinnedSession[] {
  return text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length)
    .slice(0, 12)
    .map((lines) => {
      const [head, ...rest] = lines;
      const [titlePart, minPart] = head.split("|").map((x) => x.trim());
      const minutes = Number(minPart);
      const s: PinnedSession = { title: titlePart.slice(0, 80) };
      if (minutes > 0) s.minutes = Math.min(600, Math.round(minutes));
      if (discipline === "strength") {
        const ex = rest.map(parseExercise).filter((e): e is Exercise => !!e);
        if (ex.length) s.exercises = ex;
      } else if (rest.length) s.detail = rest.join(" ").slice(0, 300);
      return s;
    })
    .filter((s) => s.title);
}

function parseExercise(line: string): Exercise | null {
  const m = line.match(/^(.*?)(?:\s+(\d{1,2})\s*[x×]\s*(\d{1,3}))?(?:\s*@\s*(\d{1,4}(?:\.\d+)?))?\s*$/i);
  if (!m || !m[1].trim()) return null;
  return { name: m[1].trim().slice(0, 60), ...(m[2] ? { sets: Number(m[2]), reps: Number(m[3]) } : {}), ...(m[4] ? { weight_lb: Number(m[4]) } : {}) };
}

/** The reverse of parsePinned, to fill the editor. */
export function formatPinned(sessions: PinnedSession[]): string {
  return sessions
    .map((s) => {
      const head = `${s.title}${s.minutes ? ` | ${s.minutes}` : ""}`;
      const body = s.exercises?.map((e) => `${e.name}${e.sets ? ` ${e.sets}x${e.reps ?? ""}` : ""}${e.weight_lb ? ` @ ${e.weight_lb}` : ""}`) ?? (s.detail ? [s.detail] : []);
      return [head, ...body].join("\n");
    })
    .join("\n\n");
}
